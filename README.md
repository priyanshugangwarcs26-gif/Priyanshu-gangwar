# CampusPulse — Multi-University Campus Event Management System

CampusPulse is a single-service full-stack web application for publishing campus events, managing seat capacities and FIFO waitlists, and checking attendees in across multiple participating universities (including the NIRF Top 300 institution list).

## Tech Stack

- **Frontend**: React 19, Vite, TypeScript, Tailwind CSS
- **Backend**: Node.js, Express, TypeScript (`tsx` in dev, `esbuild` bundle in production)
- **Database**: SQLite via `better-sqlite3` (WAL mode, foreign keys, prepared statements, `BEGIN IMMEDIATE` transactions)
- **Validation & Security**: Zod, `httpOnly` signed JWT cookies (`jsonwebtoken`), `cookie-parser`, `helmet`, `express-rate-limit`, CSRF origin guard
- **Description Drafting**: Server-side template event description drafter at `POST /api/ai/description` with per-user rate limiting

---

## Local Setup

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy environment template and configure values as needed:
   ```bash
   cp .env.example .env
   ```
   - `JWT_SECRET`: random string for signing `httpOnly` session cookies (recommended in production; ephemeral secret generated in dev if omitted).
   - `DATABASE_PATH`: SQLite database location (defaults to `./data/campuspulse.db`).
   - `ORGANIZER_INVITE_CODE`: optional invite code required when creating a new organizer account.
   - `ENABLE_DEMO_LOGIN`: set to `false` in production to hide demo quick-login shortcuts.
3. Seed the SQLite database (also auto-runs on first server start if empty):
   ```bash
   npm run seed
   ```
   To wipe all tables and re-seed from scratch:
   ```bash
   npm run seed:reset
   ```
4. Start development servers (Express API on `:3001`, Vite frontend on `:3000` with `/api` proxy):
   ```bash
   npm run dev
   ```
5. Build and run as a single production service:
   ```bash
   npm run build
   npm start
   ```

---

## Events Storage

CampusPulse persists all application data in a single SQLite database (`DATABASE_PATH`, default `./data/campuspulse.db`) initialized automatically on startup via `server/db.ts`:

- **`universities`** (`id PK, name UNIQUE`): 300+ NIRF institutions plus the 4 seeded campuses (`u1`–`u4`).
- **`users`** (`id PK, name, roll_no, email, university_id FK, role, created_at`): `UNIQUE(lower(email), lower(roll_no))`.
- **`events`** (`id PK, organizer_id FK, university_id FK, title, venue, start_at, capacity, open_to_all, description, image_url, created_at`): indexed on `(university_id, start_at)`.
- **`registrations`** (`event_id FK, user_id FK, status, checked_in_at, details_name, details_course, details_branch, details_roll_no, created_at INTEGER`, composite PK `(event_id, user_id)`): indexed on `(event_id, status)`.

### Derived Metrics & Atomic Concurrency
- **Never stored**: `registered_count`, `waitlisted_count`, `seats_remaining`, `is_past`, and `user_waitlist_position` are computed dynamically in SQL queries from live `registrations` rows and `events.capacity`.
- **Last-seat race prevention**: `POST /api/events/:id/register` executes inside an immediate SQLite write transaction (`BEGIN IMMEDIATE`). Only one concurrent request can claim the final seat (`registered`); the second sees zero remaining seats and enters `waitlisted` with a monotonically increasing integer `created_at`.
- **FIFO Waitlist Promotion**: Waitlists order strictly by `ORDER BY created_at ASC, rowid ASC`. Cancelling a `registered` spot (`POST /api/events/:id/cancel`) or raising `capacity` (`PUT /api/events/:id`) promotes the earliest waitlisted student(s) inside the same atomic transaction.

---

## Permissions

| Capability | Logged-out | Student | Organizer |
| :--- | :---: | :---: | :---: |
| Health, config, universities list, sign in / sign up | Yes | Yes | Yes |
| Browse events (`GET /api/events`, `GET /api/events/:id`) | 401 | Yes | Yes |
| Register / cancel for own university or `open_to_all` events | 401 | Yes | Yes |
| Register for another university's restricted event (`open_to_all = 0`) | 401 | 403 | 403 |
| Create events (`POST /api/events`) for own university | 401 | 403 | Yes |
| Draft descriptions via AI (`POST /api/ai/description`) | 401 | 403 | Yes |
| Edit events, inspect rosters, check in attendees (own university) | 401 | 403 | Yes |
| Edit/manage events belonging to another university | 401 | 403 | 403 |

When `ORGANIZER_INVITE_CODE` is set in the environment, creating a new account with `role: "organizer"` requires submitting that matching invite code (`403` otherwise).

---

## API Reference

| Endpoint | Auth / Role | Description |
| :--- | :--- | :--- |
| `GET /api/health` | Public | Liveness check (`{ ok: true }`) |
| `GET /api/config` | Public | Client flags (`organizerInviteRequired`, `demoLoginEnabled`) |
| `GET /api/universities` | Public | Ordered list of participating universities |
| `GET /api/auth/me` | Public | Current signed-in user from cookie, or `null` |
| `POST /api/auth/login` | Public | Sign in by `email` + `roll_no`, sets `httpOnly` cookie |
| `POST /api/auth/register` | Public | Create student/organizer account (enforces invite code if set) |
| `POST /api/auth/demo` | Public | Quick demo sign-in (`student` or `organizer`) when enabled |
| `POST /api/auth/logout` | Public | Clear session cookie |
| `GET /api/events` | Authenticated | List events (`scope=mine`, `universityId`, `q`, `status`) |
| `GET /api/events/:id` | Authenticated | Single event with derived counts & viewer status |
| `POST /api/events/:id/register` | Authenticated | Atomic registration or waitlist entry (optional `details`) |
| `POST /api/events/:id/cancel` | Authenticated | Cancel active registration & FIFO-promote next waitlisted user |
| `POST /api/events` | Organizer | Create event for organizer's university |
| `PUT /api/events/:id` | Organizer (own uni) | Update event details; promotes waitlist if capacity increases |
| `GET /api/events/:id/attendees` | Organizer (own uni) | Ordered registered & waitlisted attendee lists |
| `POST /api/events/:id/checkin` | Organizer (own uni) | Mark registered attendee checked in (`checked_in_at`) |
| `POST /api/events/:id/undo-checkin` | Organizer (own uni) | Clear `checked_in_at` timestamp |
| `POST /api/ai/description` | Organizer | Draft 2–3 sentence event description template |

---

## Automated Tests (`npm test`)

Run the integration suite (`tests/api.test.ts`), which spins up a fresh temporary SQLite database and real Express HTTP server:

| Test | Scenario Verified | Status |
| :--- | :--- | :--- |
| **T1** | Auth cookie login, `/api/auth/me` session verification, and logout clearing | PASS |
| **T2** | Simultaneous registration race for last seat of `evt-1` (1 registered + `gotLastSeat`, 1 waitlisted `#1`) | PASS |
| **T3** | FIFO waitlist auto-promotion (`evt-3`: Neha Bansal -> Asha Verma) across consecutive cancellations | PASS |
| **T4** | University restriction (`403` for restricted external event), `open_to_all` cross-campus access, past event `400` | PASS |
| **T5** | Unauthenticated `401`, student->organizer `403`, cross-university organizer `403`, invite code guard | PASS |
| **T6** | Organizer event create, capacity edit, check-in / undo check-in, and AI description endpoint | PASS |

---

## Authentication & AI Disclosure

- **Identity Check vs. Production Auth**: Sign-in verifies an account using email + roll number without passwords, keeping onboarding frictionless for campus demos. In a production university rollout, replace `POST /api/auth/login` with campus SSO (SAML/OAuth2) or one-time email verification links (`ORGANIZER_INVITE_CODE` adds an extra layer around new organizer signups in the meantime).
- **Description Drafting**: Calls to `POST /api/ai/description` generate a 2–3 sentence event description on the server using category-aware templates (`source: "mock"`) bounded by a per-user rate limit, so no external API key is required for deployment.

---

## Deployment (Render / Railway)

CampusPulse compiles into one self-contained Node service (`dist/` + `server.js`) that serves both `/api/*` and the SPA frontend with zero CORS setup required:

1. **Build Command**: `npm install && npm run build`
2. **Start Command**: `npm start`
3. **Environment Variables**:
   - `NODE_ENV=production`
   - `JWT_SECRET=<strong-random-32+-char-string>`
   - `ORGANIZER_INVITE_CODE=<optional-secret>`
   - `ENABLE_DEMO_LOGIN=false` (recommended for live deployments)
4. **Persistent Storage**:
   - **Recommended**: Mount a persistent disk at `/var/data` and set `DATABASE_PATH=/var/data/campuspulse.db` so registrations survive deploys/restarts.
   - **Ephemeral disk caveat**: Without a persistent disk mount, container restarts wipe `./data/campuspulse.db` and `server.ts` will re-seed default data on startup.

---

## How It Works (Architecture & Viva Walkthrough)

1. **Single-Origin Full-Stack Serving**: In development, Vite serves port `3000` and proxies `/api/*` to Express on port `3001`. In production, Express serves static assets from `dist/` (including event images under `dist/src/assets/images/`), answers API calls on `/api/*`, and falls back all unknown non-API routes to `dist/index.html` for client-side routing.
2. **Seat Integrity Under Race Conditions**: Because SQLite handles concurrent readers/writers safely with `WAL` + `BEGIN IMMEDIATE`, checking `capacity - registered_count` and inserting a new `registered` or `waitlisted` row occurs inside an uninterruptible write lock. Two students clicking Register at the exact same millisecond can never overbook an event.
3. **Strict Queue Determinism**: Waitlist positions are never stored in mutable arrays—instead, SQLite assigns every registration a strictly increasing integer `created_at` sequence inside the transaction, and queries calculate positions dynamically via `ROW_NUMBER() OVER (PARTITION BY event_id ORDER BY created_at ASC, rowid ASC)`.
4. **Session & Request Hardening**: Session JWTs are stored exclusively in `httpOnly` cookies (`SameSite=None; Secure; Partitioned` over HTTPS proxies, `SameSite=Lax` on HTTP localhost). State-changing routes enforce `X-Requested-With` / same-origin checks against CSRF, while every request payload is validated and stripped by Zod before reaching prepared SQLite statements.
