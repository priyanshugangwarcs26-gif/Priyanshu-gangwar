import type {
  AttendeeDetail,
  CreateEventInput,
  EventView,
  LoginInput,
  Registration,
  RegistrationDetails,
  University,
  UpdateEventInput,
  User,
} from './types';

let currentUserCache: User | null = null;

async function apiFetch<T>(url: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set('X-Requested-With', 'CampusPulse');
  if (init.body !== undefined && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const method = (init.method ?? 'GET').toUpperCase();
  const maxAttempts = method === 'GET' ? 5 : 1;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    let response: Response;
    try {
      response = await fetch(url, {
        ...init,
        headers,
        credentials: 'include',
      });
    } catch (err) {
      if (attempt < maxAttempts) {
        await new Promise((r) => setTimeout(r, 350 * attempt));
        continue;
      }
      throw err;
    }

    const text = await response.text();
    let parsed: unknown = null;
    if (text) {
      try {
        parsed = JSON.parse(text);
      } catch {
        parsed = null;
      }
    }

    // Retry transient startup/proxy errors (e.g. Vite proxy ECONNREFUSED while Express boots)
    const isTransientProxyFailure =
      method === 'GET' &&
      (response.status === 502 ||
        response.status === 503 ||
        response.status === 504 ||
        (response.status === 500 && parsed === null));

    if (isTransientProxyFailure && attempt < maxAttempts) {
      await new Promise((r) => setTimeout(r, 350 * attempt));
      continue;
    }

    if (!response.ok) {
      if (response.status === 401) {
        currentUserCache = null;
      }
      const errObj = parsed as { error?: { message?: string } } | null;
      const message =
        errObj?.error?.message || `Request failed (${response.status} ${response.statusText})`;
      throw new Error(message);
    }

    if (parsed === null) {
      throw new Error('Server returned an empty or invalid response.');
    }

    return parsed as T;
  }

  throw new Error('Request failed after retries.');
}

export async function getConfig(): Promise<{
  organizerInviteRequired: boolean;
  demoLoginEnabled: boolean;
}> {
  const data = await apiFetch<{
    organizerInviteRequired?: boolean;
    demoLoginEnabled?: boolean;
  }>('/api/config');
  return {
    organizerInviteRequired: Boolean(data?.organizerInviteRequired),
    demoLoginEnabled: Boolean(data?.demoLoginEnabled),
  };
}

export async function getCurrentUser(): Promise<User | null> {
  const data = await apiFetch<{ user?: User | null }>('/api/auth/me');
  const user = data?.user ?? null;
  currentUserCache = user;
  return user;
}

export function getCurrentUserSync(): User | null {
  return currentUserCache ? { ...currentUserCache } : null;
}

export async function login(
  input: Pick<LoginInput, 'email' | 'roll_no'>
): Promise<{ user: User | null; notFound: boolean }> {
  const data = await apiFetch<{ user: User | null; notFound: boolean }>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({
      email: input.email,
      roll_no: input.roll_no,
    }),
  });
  currentUserCache = data.user;
  return data;
}

export async function createAccount(
  input: LoginInput & { invite_code?: string }
): Promise<User> {
  const data = await apiFetch<{ user: User }>('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  currentUserCache = data.user;
  return data.user;
}

export async function loginWithDemo(role: 'student' | 'organizer'): Promise<User> {
  const data = await apiFetch<{ user: User }>('/api/auth/demo', {
    method: 'POST',
    body: JSON.stringify({ role }),
  });
  currentUserCache = data.user;
  return data.user;
}

export async function logout(): Promise<void> {
  await apiFetch<{ ok: boolean }>('/api/auth/logout', {
    method: 'POST',
  });
  currentUserCache = null;
}

export async function getUniversities(): Promise<University[]> {
  return apiFetch<University[]>('/api/universities');
}

export async function getEvents(): Promise<EventView[]> {
  return apiFetch<EventView[]>('/api/events');
}

export async function getEvent(id: string): Promise<EventView | null> {
  try {
    return await apiFetch<EventView>(`/api/events/${encodeURIComponent(id)}`);
  } catch (err) {
    if (err instanceof Error && err.message === 'Event not found.') {
      return null;
    }
    throw err;
  }
}

export async function register(
  eventId: string,
  details?: RegistrationDetails
): Promise<{
  event: EventView;
  status: 'registered' | 'waitlisted';
  gotLastSeat: boolean;
  waitlistPosition: number | null;
}> {
  return apiFetch<{
    event: EventView;
    status: 'registered' | 'waitlisted';
    gotLastSeat: boolean;
    waitlistPosition: number | null;
  }>(`/api/events/${encodeURIComponent(eventId)}/register`, {
    method: 'POST',
    body: JSON.stringify(details ? { details } : {}),
  });
}

export async function cancelRegistration(eventId: string): Promise<{
  event: EventView;
  promotedUserName: string | null;
}> {
  return apiFetch<{
    event: EventView;
    promotedUserName: string | null;
  }>(`/api/events/${encodeURIComponent(eventId)}/cancel`, {
    method: 'POST',
  });
}

export async function getEventAttendees(eventId: string): Promise<{
  registered: AttendeeDetail[];
  waitlisted: AttendeeDetail[];
}> {
  return apiFetch<{
    registered: AttendeeDetail[];
    waitlisted: AttendeeDetail[];
  }>(`/api/events/${encodeURIComponent(eventId)}/attendees`);
}

export async function checkIn(eventId: string, userId: string): Promise<Registration> {
  return apiFetch<Registration>(`/api/events/${encodeURIComponent(eventId)}/checkin`, {
    method: 'POST',
    body: JSON.stringify({ userId }),
  });
}

export async function undoCheckIn(eventId: string, userId: string): Promise<Registration> {
  return apiFetch<Registration>(`/api/events/${encodeURIComponent(eventId)}/undo-checkin`, {
    method: 'POST',
    body: JSON.stringify({ userId }),
  });
}

export async function createEvent(data: CreateEventInput): Promise<EventView> {
  return apiFetch<EventView>('/api/events', {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

export async function updateEvent(id: string, data: UpdateEventInput): Promise<EventView> {
  return apiFetch<EventView>(`/api/events/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: JSON.stringify(data),
  });
}

export async function generateDescriptionWithSource(
  title: string,
  venue: string
): Promise<{ description: string; source: 'gemini' | 'mock' }> {
  return apiFetch<{ description: string; source: 'gemini' | 'mock' }>('/api/ai/description', {
    method: 'POST',
    body: JSON.stringify({ title, venue }),
  });
}

export async function generateDescription(title: string, venue: string): Promise<string> {
  const res = await generateDescriptionWithSource(title, venue);
  return res.description;
}
