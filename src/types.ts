export type UserRole = 'student' | 'organizer';

export type RegistrationStatus = 'registered' | 'waitlisted' | 'cancelled';

export interface University {
  id: string;
  name: string;
}

export interface User {
  id: string;
  name: string;
  roll_no: string;
  email: string;
  university_id: string;
  role: UserRole;
}

export interface EventRecord {
  id: string;
  organizer_id: string;
  university_id: string;
  title: string;
  venue: string;
  start_at: string; // ISO string
  capacity: number;
  open_to_all: boolean;
  description?: string;
  image_url?: string;
}

export interface RegistrationDetails {
  name: string;
  course: string;
  branch: string;
  roll_no: string;
}

export interface Registration {
  event_id: string;
  user_id: string;
  status: RegistrationStatus;
  checked_in_at: string | null;
  details?: RegistrationDetails;
}

export interface EventView extends EventRecord {
  university_name: string;
  organizer_name: string;
  registered_count: number;
  waitlisted_count: number;
  seats_remaining: number;
  is_past: boolean;
  user_registration: Registration | null;
  user_waitlist_position: number | null;
}

export interface AttendeeDetail {
  registration: Registration;
  user: User;
  university_name: string;
  waitlist_position: number | null;
}

export interface LoginInput {
  name: string;
  roll_no: string;
  email: string;
  university_id: string;
  role: UserRole;
}

export interface CreateEventInput {
  title: string;
  venue: string;
  start_at: string;
  capacity: number;
  open_to_all: boolean;
  description?: string;
  image_url?: string;
}

export interface UpdateEventInput extends CreateEventInput {}
