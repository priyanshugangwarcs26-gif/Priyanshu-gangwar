import assert from 'node:assert/strict';
import fs from 'node:fs';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../server/app';
import { createDatabase } from '../server/db';
import { seedDatabase } from '../server/seed';

interface TestResult {
  id: string;
  name: string;
  passed: boolean;
  detail: string;
}

class HttpClient {
  private readonly baseUrl: string;
  private cookieHeader = '';

  constructor(baseUrl: string) {
    this.baseUrl = baseUrl;
  }

  async request<T = unknown>(
    method: string,
    urlPath: string,
    body?: unknown
  ): Promise<{ status: number; data: T }> {
    const headers: Record<string, string> = {
      'X-Requested-With': 'CampusPulse',
    };
    if (this.cookieHeader) {
      headers.Cookie = this.cookieHeader;
    }
    if (body !== undefined) {
      headers['Content-Type'] = 'application/json';
    }

    const res = await fetch(`${this.baseUrl}${urlPath}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });

    const getSetCookie = (
      res.headers as unknown as { getSetCookie?: () => string[] }
    ).getSetCookie;
    const setCookies = typeof getSetCookie === 'function' ? getSetCookie.call(res.headers) : [];
    const singleCookie = res.headers.get('set-cookie');
    const rawCookies = setCookies.length > 0 ? setCookies : singleCookie ? [singleCookie] : [];

    for (const raw of rawCookies) {
      const pair = raw.split(';')[0];
      const [name, value] = pair.split('=');
      if (name === 'campuspulse_session') {
        this.cookieHeader = value ? `${name}=${value}` : '';
      }
    }

    const text = await res.text();
    const data = (text ? JSON.parse(text) : null) as T;
    return { status: res.status, data };
  }

  get<T = unknown>(urlPath: string) {
    return this.request<T>('GET', urlPath);
  }

  post<T = unknown>(urlPath: string, body?: unknown) {
    return this.request<T>('POST', urlPath, body);
  }

  put<T = unknown>(urlPath: string, body?: unknown) {
    return this.request<T>('PUT', urlPath, body);
  }
}

async function runTests() {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'campuspulse-test-'));
  const tempDbPath = path.join(tempDir, 'test.db');
  const db = createDatabase(tempDbPath);
  seedDatabase(db, { reset: true });

  const app = createApp(db);
  const server = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const port = (server.address() as AddressInfo).port;
  const baseUrl = `http://127.0.0.1:${port}`;

  const results: TestResult[] = [];

  async function testCase(id: string, name: string, fn: () => Promise<void>) {
    try {
      await fn();
      results.push({ id, name, passed: true, detail: 'OK' });
    } catch (err) {
      results.push({
        id,
        name,
        passed: false,
        detail: err instanceof Error ? err.message : String(err),
      });
    }
  }

  try {
    // T1: Auth session round-trip
    await testCase('T1', 'Auth cookie login, /me check, and logout round-trip', async () => {
      const client = new HttpClient(baseUrl);
      const before = await client.get<{ user: unknown }>('/api/auth/me');
      assert.equal(before.status, 200);
      assert.equal(before.data.user, null);

      const loginRes = await client.post<{ user: { id: string; role: string }; notFound: boolean }>(
        '/api/auth/login',
        { email: 'asha.verma@dtu.ac.in', roll_no: '21CS045' }
      );
      assert.equal(loginRes.status, 200);
      assert.equal(loginRes.data.notFound, false);
      assert.equal(loginRes.data.user.id, 'user-stu-1');

      const meRes = await client.get<{ user: { id: string } | null }>('/api/auth/me');
      assert.equal(meRes.status, 200);
      assert.equal(meRes.data.user?.id, 'user-stu-1');

      const logoutRes = await client.post('/api/auth/logout');
      assert.equal(logoutRes.status, 200);

      const after = await client.get<{ user: unknown }>('/api/auth/me');
      assert.equal(after.status, 200);
      assert.equal(after.data.user, null);
    });

    // T2: Concurrent registration race for last seat on evt-1
    await testCase('T2', 'Atomic concurrent registration for final seat (evt-1)', async () => {
      const asha = new HttpClient(baseUrl);
      const racer = new HttpClient(baseUrl);

      await asha.post('/api/auth/login', {
        email: 'asha.verma@dtu.ac.in',
        roll_no: '21CS045',
      });
      const regUser = await racer.post<{ user: { id: string } }>('/api/auth/register', {
        name: 'Race Student',
        roll_no: '24CS999',
        email: 'race.student@dtu.ac.in',
        university_id: 'u1',
        role: 'student',
      });
      assert.equal(regUser.status, 201);

      const [resA, resB] = await Promise.all([
        asha.post<{ status: string; gotLastSeat: boolean; waitlistPosition: number | null }>(
          '/api/events/evt-1/register',
          {
            details: {
              name: 'Asha Verma',
              course: 'B.Tech',
              branch: 'CSE',
              roll_no: '21CS045',
            },
          }
        ),
        racer.post<{ status: string; gotLastSeat: boolean; waitlistPosition: number | null }>(
          '/api/events/evt-1/register',
          {
            details: {
              name: 'Race Student',
              course: 'B.Tech',
              branch: 'CSE',
              roll_no: '24CS999',
            },
          }
        ),
      ]);

      assert.equal(resA.status, 200);
      assert.equal(resB.status, 200);

      const statuses = [resA.data.status, resB.data.status].sort();
      assert.deepEqual(statuses, ['registered', 'waitlisted']);

      const winner = resA.data.status === 'registered' ? resA.data : resB.data;
      const waitlister = resA.data.status === 'waitlisted' ? resA.data : resB.data;
      assert.equal(winner.gotLastSeat, true);
      assert.equal(waitlister.waitlistPosition, 1);

      const evtCheck = await asha.get<{
        registered_count: number;
        seats_remaining: number;
        waitlisted_count: number;
      }>('/api/events/evt-1');
      assert.equal(evtCheck.data.registered_count, 5);
      assert.equal(evtCheck.data.seats_remaining, 0);
      assert.equal(evtCheck.data.waitlisted_count, 1);
    });

    // T3: FIFO waitlist promotion on cancellation (evt-3)
    await testCase('T3', 'FIFO waitlist promotion on cancellation (evt-3)', async () => {
      const kabir = new HttpClient(baseUrl);
      const diya = new HttpClient(baseUrl);
      const asha = new HttpClient(baseUrl);

      await kabir.post('/api/auth/login', {
        email: 'kabir.nair@dtu.ac.in',
        roll_no: '22ME108',
      });
      await diya.post('/api/auth/login', {
        email: 'diya.sharma@dtu.ac.in',
        roll_no: '23EC019',
      });
      await asha.post('/api/auth/login', {
        email: 'asha.verma@dtu.ac.in',
        roll_no: '21CS045',
      });

      const cancel1 = await kabir.post<{ promotedUserName: string | null }>(
        '/api/events/evt-3/cancel'
      );
      assert.equal(cancel1.status, 200);
      assert.equal(cancel1.data.promotedUserName, 'Neha Bansal');

      const ashaAfter1 = await asha.get<{
        user_waitlist_position: number | null;
        user_registration: { status: string } | null;
      }>('/api/events/evt-3');
      assert.equal(ashaAfter1.data.user_registration?.status, 'waitlisted');
      assert.equal(ashaAfter1.data.user_waitlist_position, 1);

      const cancel2 = await diya.post<{ promotedUserName: string | null }>(
        '/api/events/evt-3/cancel'
      );
      assert.equal(cancel2.status, 200);
      assert.equal(cancel2.data.promotedUserName, 'Asha Verma');

      const ashaAfter2 = await asha.get<{
        user_waitlist_position: number | null;
        user_registration: { status: string } | null;
      }>('/api/events/evt-3');
      assert.equal(ashaAfter2.data.user_registration?.status, 'registered');
      assert.equal(ashaAfter2.data.user_waitlist_position, null);
    });

    // T4: University eligibility, open_to_all, and past event enforcement
    await testCase('T4', 'University eligibility, open_to_all, and past event checks', async () => {
      const arjun = new HttpClient(baseUrl); // u2 (LSU)
      await arjun.post('/api/auth/login', {
        email: 'arjun.tiwari@lsu.ac.in',
        roll_no: '21BA114',
      });

      // Restricted DTU event rejected for LSU student
      const restricted = await arjun.post<{ error: { message: string } }>(
        '/api/events/evt-6/register'
      );
      assert.equal(restricted.status, 403);
      assert.equal(
        restricted.data.error.message,
        'Only for Delhi Technical University students.'
      );

      // Open-to-all PIT event succeeds for LSU student
      const openRes = await arjun.post<{ status: string }>('/api/events/evt-9/register');
      assert.equal(openRes.status, 200);
      assert.equal(openRes.data.status, 'registered');

      // Past event registration rejected for eligible DTU student
      const dtuFresh = new HttpClient(baseUrl);
      await dtuFresh.post('/api/auth/login', {
        email: 'race.student@dtu.ac.in',
        roll_no: '24CS999',
      });
      const pastRes = await dtuFresh.post<{ error: { message: string } }>(
        '/api/events/evt-5/register'
      );
      assert.equal(pastRes.status, 400);
      assert.equal(
        pastRes.data.error.message,
        'Registration is closed because this event has ended.'
      );
    });

    // T5: Unauthenticated access & cross-university/role RBAC
    await testCase('T5', 'RBAC & organizer university isolation enforcement', async () => {
      const anon = new HttpClient(baseUrl);
      const anonEvents = await anon.get('/api/events');
      assert.equal(anonEvents.status, 401);

      const student = new HttpClient(baseUrl);
      await student.post('/api/auth/login', {
        email: 'asha.verma@dtu.ac.in',
        roll_no: '21CS045',
      });

      const stuCreate = await student.post('/api/events', {
        title: 'Unauthorized Event',
        venue: 'Hall 1',
        start_at: new Date(Date.now() + 86_400_000).toISOString(),
        capacity: 10,
        open_to_all: false,
      });
      assert.equal(stuCreate.status, 403);

      const stuAttendees = await student.get('/api/events/evt-1/attendees');
      assert.equal(stuAttendees.status, 403);

      // DTU Organizer cannot manage PIT event evt-9
      const dtuOrg = new HttpClient(baseUrl);
      await dtuOrg.post('/api/auth/login', {
        email: 'rohan.mehta@dtu.ac.in',
        roll_no: 'ORG-DTU-01',
      });
      const crossUni = await dtuOrg.get('/api/events/evt-9/attendees');
      assert.equal(crossUni.status, 403);

      // Organizer invite code guard when configured
      const prevInvite = process.env.ORGANIZER_INVITE_CODE;
      process.env.ORGANIZER_INVITE_CODE = 'SECRET-INVITE';
      try {
        const badInvite = await new HttpClient(baseUrl).post('/api/auth/register', {
          name: 'Blocked Org',
          roll_no: 'ORG-BAD-1',
          email: 'blocked.org@dtu.ac.in',
          university_id: 'u1',
          role: 'organizer',
          invite_code: 'WRONG',
        });
        assert.equal(badInvite.status, 403);
      } finally {
        if (prevInvite === undefined) {
          delete process.env.ORGANIZER_INVITE_CODE;
        } else {
          process.env.ORGANIZER_INVITE_CODE = prevInvite;
        }
      }
    });

    // T6: Organizer lifecycle (create, edit, check-in/undo, AI draft)
    await testCase('T6', 'Organizer event create, edit, check-in, and AI draft', async () => {
      const org = new HttpClient(baseUrl);
      await org.post('/api/auth/login', {
        email: 'rohan.mehta@dtu.ac.in',
        roll_no: 'ORG-DTU-01',
      });

      const futureIso = new Date(Date.now() + 5 * 86_400_000).toISOString();
      const created = await org.post<{ id: string; capacity: number; university_id: string }>(
        '/api/events',
        {
          title: 'Distributed SQLite Architecture Talk',
          venue: 'Seminar Hall 2',
          start_at: futureIso,
          capacity: 25,
          open_to_all: true,
          description: 'Deep dive into write transactions.',
        }
      );
      assert.equal(created.status, 201);
      assert.equal(created.data.university_id, 'u1');
      assert.equal(created.data.capacity, 25);

      const edited = await org.put<{ capacity: number; title: string }>(
        `/api/events/${created.data.id}`,
        {
          title: 'Distributed SQLite & Express Talk',
          venue: 'Seminar Hall 2',
          start_at: futureIso,
          capacity: 40,
          open_to_all: true,
        }
      );
      assert.equal(edited.status, 200);
      assert.equal(edited.data.capacity, 40);

      const checkedIn = await org.post<{ checked_in_at: string | null }>(
        '/api/events/evt-6/checkin',
        { userId: 'user-stu-1' }
      );
      assert.equal(checkedIn.status, 200);
      assert.ok(checkedIn.data.checked_in_at);

      const undone = await org.post<{ checked_in_at: string | null }>(
        '/api/events/evt-6/undo-checkin',
        { userId: 'user-stu-1' }
      );
      assert.equal(undone.status, 200);
      assert.equal(undone.data.checked_in_at, null);

      const aiDraft = await org.post<{ description: string; source: 'gemini' | 'mock' }>(
        '/api/ai/description',
        { title: 'Distributed SQLite Talk', venue: 'Seminar Hall 2' }
      );
      assert.equal(aiDraft.status, 200);
      assert.ok(aiDraft.data.description.length > 20);
      assert.ok(aiDraft.data.source === 'gemini' || aiDraft.data.source === 'mock');
    });
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    db.close();
    fs.rmSync(tempDir, { recursive: true, force: true });
  }

  console.log('\nCampusPulse API Integration Test Results:');
  console.log('------------------------------------------------------------------------');
  for (const r of results) {
    const statusLabel = r.passed ? 'PASS' : 'FAIL';
    console.log(`${statusLabel.padEnd(5)} | ${r.id} | ${r.name}${r.passed ? '' : ` -> ${r.detail}`}`);
  }
  console.log('------------------------------------------------------------------------');

  const failed = results.filter((r) => !r.passed);
  console.log(`${results.length - failed.length}/${results.length} tests passed.\n`);
  if (failed.length > 0) {
    process.exit(1);
  }
}

runTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
