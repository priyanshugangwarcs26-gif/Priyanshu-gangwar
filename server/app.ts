import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type Database from 'better-sqlite3';
import cookieParser from 'cookie-parser';
import express, { type NextFunction, type Request, type Response } from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import { z } from 'zod';
import type {
  AttendeeDetail,
  EventView,
  Registration,
  University,
  User,
} from '../src/types';
import { resolveEventImage } from '../src/utils/eventImages';
import { draftEventDescription } from './ai';
import {
  type AuthedRequest,
  clearSessionCookie,
  csrfOriginGuard,
  requireAuth,
  resolveSessionUser,
  signSessionCookie,
} from './auth';

class HttpError extends Error {
  status: number;
  code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function formatZodError(error: z.ZodError): string {
  return error.issues[0]?.message || 'Invalid request data.';
}

function isPastTimestamp(isoString: string): boolean {
  const ts = new Date(isoString).getTime();
  return Number.isNaN(ts) ? false : ts < Date.now();
}

function isSafeImageUrl(val: string): boolean {
  const trimmed = val.trim();
  if (!trimmed) return true;
  if (trimmed.startsWith('/')) return !trimmed.startsWith('//');
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

interface RawEventRow {
  id: string;
  organizer_id: string;
  university_id: string;
  title: string;
  venue: string;
  start_at: string;
  capacity: number;
  open_to_all: number;
  description: string | null;
  image_url: string | null;
  university_name: string;
  organizer_name: string;
}

interface RawRegistrationRow {
  event_id: string;
  user_id: string;
  status: 'registered' | 'waitlisted' | 'cancelled';
  checked_in_at: string | null;
  details_name: string | null;
  details_course: string | null;
  details_branch: string | null;
  details_roll_no: string | null;
}

function mapRegistrationRow(row: RawRegistrationRow): Registration {
  const reg: Registration = {
    event_id: row.event_id,
    user_id: row.user_id,
    status: row.status,
    checked_in_at: row.checked_in_at,
  };
  if (row.details_name && row.details_course && row.details_branch && row.details_roll_no) {
    reg.details = {
      name: row.details_name,
      course: row.details_course,
      branch: row.details_branch,
      roll_no: row.details_roll_no,
    };
  }
  return reg;
}

function loadEventViews(
  db: Database.Database,
  viewer: User | null,
  singleEventId?: string
): EventView[] {
  const baseSql = `
    SELECT
      e.id,
      e.organizer_id,
      e.university_id,
      e.title,
      e.venue,
      e.start_at,
      e.capacity,
      e.open_to_all,
      e.description,
      e.image_url,
      uni.name AS university_name,
      org.name AS organizer_name
    FROM events e
    JOIN universities uni ON uni.id = e.university_id
    JOIN users org ON org.id = e.organizer_id
    ${singleEventId ? 'WHERE e.id = ?' : 'ORDER BY e.rowid DESC'}
  `;

  const eventRows = (
    singleEventId ? db.prepare(baseSql).all(singleEventId) : db.prepare(baseSql).all()
  ) as RawEventRow[];

  if (eventRows.length === 0) return [];

  const countsQuery = singleEventId
    ? `
      SELECT
        event_id,
        SUM(CASE WHEN status = 'registered' THEN 1 ELSE 0 END) AS registered_count,
        SUM(CASE WHEN status = 'waitlisted' THEN 1 ELSE 0 END) AS waitlisted_count
      FROM registrations
      WHERE event_id = ?
      GROUP BY event_id
    `
    : `
      SELECT
        event_id,
        SUM(CASE WHEN status = 'registered' THEN 1 ELSE 0 END) AS registered_count,
        SUM(CASE WHEN status = 'waitlisted' THEN 1 ELSE 0 END) AS waitlisted_count
      FROM registrations
      GROUP BY event_id
    `;

  const countsRows = (
    singleEventId ? db.prepare(countsQuery).all(singleEventId) : db.prepare(countsQuery).all()
  ) as Array<{ event_id: string; registered_count: number; waitlisted_count: number }>;

  const countsMap = new Map(countsRows.map((c) => [c.event_id, c]));

  const viewerRegMap = new Map<string, Registration>();
  const viewerPosMap = new Map<string, number>();

  if (viewer) {
    const userRegSql = singleEventId
      ? `SELECT event_id, user_id, status, checked_in_at, details_name, details_course, details_branch, details_roll_no FROM registrations WHERE user_id = ? AND event_id = ?`
      : `SELECT event_id, user_id, status, checked_in_at, details_name, details_course, details_branch, details_roll_no FROM registrations WHERE user_id = ?`;

    const userRegRows = (
      singleEventId
        ? db.prepare(userRegSql).all(viewer.id, singleEventId)
        : db.prepare(userRegSql).all(viewer.id)
    ) as RawRegistrationRow[];

    for (const r of userRegRows) {
      viewerRegMap.set(r.event_id, mapRegistrationRow(r));
    }

    const posSql = singleEventId
      ? `
        SELECT event_id, position FROM (
          SELECT event_id, user_id, ROW_NUMBER() OVER (PARTITION BY event_id ORDER BY created_at ASC, rowid ASC) AS position
          FROM registrations
          WHERE status = 'waitlisted' AND event_id = ?
        ) WHERE user_id = ?
      `
      : `
        SELECT event_id, position FROM (
          SELECT event_id, user_id, ROW_NUMBER() OVER (PARTITION BY event_id ORDER BY created_at ASC, rowid ASC) AS position
          FROM registrations
          WHERE status = 'waitlisted'
        ) WHERE user_id = ?
      `;

    const posRows = (
      singleEventId
        ? db.prepare(posSql).all(singleEventId, viewer.id)
        : db.prepare(posSql).all(viewer.id)
    ) as Array<{ event_id: string; position: number }>;

    for (const p of posRows) {
      viewerPosMap.set(p.event_id, p.position);
    }
  }

  return eventRows.map((row) => {
    const counts = countsMap.get(row.id);
    const registeredCount = Number(counts?.registered_count ?? 0);
    const waitlistedCount = Number(counts?.waitlisted_count ?? 0);
    const seatsRemaining = Math.max(0, row.capacity - registeredCount);
    const userRegistration = viewerRegMap.get(row.id) ?? null;

    return {
      id: row.id,
      organizer_id: row.organizer_id,
      university_id: row.university_id,
      title: row.title,
      venue: row.venue,
      start_at: row.start_at,
      capacity: row.capacity,
      open_to_all: Boolean(row.open_to_all),
      description: row.description ?? undefined,
      image_url: resolveEventImage(row.title, row.image_url ?? undefined),
      university_name: row.university_name,
      organizer_name: row.organizer_name,
      registered_count: registeredCount,
      waitlisted_count: waitlistedCount,
      seats_remaining: seatsRemaining,
      is_past: isPastTimestamp(row.start_at),
      user_registration: userRegistration,
      user_waitlist_position:
        userRegistration?.status === 'waitlisted' ? viewerPosMap.get(row.id) ?? null : null,
    };
  });
}

function loadSingleEventView(db: Database.Database, eventId: string, viewer: User | null): EventView {
  const list = loadEventViews(db, viewer, eventId);
  if (list.length === 0) {
    throw new HttpError(404, 'NOT_FOUND', 'Event not found.');
  }
  return list[0];
}

const loginSchema = z.object({
  email: z.string().trim().email('Enter a valid university email address.'),
  roll_no: z.string().trim().min(1, 'Roll number is required.').max(64),
});

const registerAccountSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Full name must be at least 2 characters.')
    .max(120, 'Full name is too long.'),
  roll_no: z
    .string()
    .trim()
    .min(1, 'Roll number is required.')
    .max(64, 'Roll number is too long.')
    .regex(/^[A-Za-z0-9-/]+$/, 'Use letters, numbers, hyphens (-), or slashes (/) only.'),
  email: z.string().trim().email('Enter a valid university email address.').max(160),
  university_id: z.string().trim().min(1, 'Select your university.'),
  role: z.enum(['student', 'organizer']),
  invite_code: z.string().trim().max(128).optional(),
});

const demoLoginSchema = z.object({
  role: z.enum(['student', 'organizer']),
});

const registerEventBodySchema = z.object({
  details: z
    .object({
      name: z.string().max(120),
      course: z.string().max(120),
      branch: z.string().max(120),
      roll_no: z.string().max(64),
    })
    .optional(),
});

const checkInBodySchema = z.object({
  userId: z.string().trim().min(1, 'User ID is required.'),
});

const eventPayloadSchema = z.object({
  title: z.string().max(300, 'Title cannot exceed 300 characters.'),
  venue: z.string().max(200, 'Venue cannot exceed 200 characters.'),
  start_at: z.string().trim().min(1, 'Event date and time are required.'),
  capacity: z.number(),
  open_to_all: z.boolean().optional().default(false),
  description: z.string().max(2000, 'Description cannot exceed 2000 characters.').optional(),
  image_url: z
    .string()
    .max(500)
    .refine(isSafeImageUrl, 'Invalid event image URL.')
    .optional(),
});

const aiDescriptionSchema = z.object({
  title: z.string().max(200).optional().default(''),
  venue: z.string().max(200).optional().default(''),
});

export interface CreateAppOptions {
  staticDir?: string;
}

export function createApp(db: Database.Database, options: CreateAppOptions = {}): express.Express {
  const app = express();
  const lastCreatedAtSeq = { value: 0 };

  function nextMonotonicSeq(): number {
    const row = db
      .prepare('SELECT COALESCE(MAX(created_at), 0) AS max_ts FROM registrations')
      .get() as { max_ts: number };
    const seq = Math.max(Date.now(), row.max_ts + 1, lastCreatedAtSeq.value + 1);
    lastCreatedAtSeq.value = seq;
    return seq;
  }

  app.set('trust proxy', 1);

  app.use(
    helmet({
      // Disabled so the app renders smoothly inside preview iframes and loads Google Fonts
      contentSecurityPolicy: false,
      frameguard: false,
    })
  );
  app.use(express.json({ limit: '256kb' }));
  app.use(cookieParser());
  app.use('/api', csrfOriginGuard);

  const authRateLimiter = rateLimit({
    windowMs: 60_000,
    max: 100,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: {
      error: {
        message: 'Too many authentication requests. Please wait a minute and try again.',
        code: 'RATE_LIMITED',
      },
    },
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/api/config', (_req, res) => {
    res.json({
      organizerInviteRequired: Boolean(process.env.ORGANIZER_INVITE_CODE?.trim()),
      demoLoginEnabled: process.env.ENABLE_DEMO_LOGIN !== 'false',
    });
  });

  app.get('/api/universities', (_req, res) => {
    const rows = db
      .prepare('SELECT id, name FROM universities ORDER BY rowid ASC')
      .all() as University[];
    res.json(rows);
  });

  app.get('/api/auth/me', (req, res) => {
    const user = resolveSessionUser(db, req);
    res.json({ user });
  });

  app.post('/api/auth/login', authRateLimiter, (req, res) => {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: { message: formatZodError(parsed.error), code: 'VALIDATION_ERROR' },
      });
      return;
    }

    const { email, roll_no } = parsed.data;
    const matched = db
      .prepare(
        'SELECT id, name, roll_no, email, university_id, role FROM users WHERE lower(email) = lower(?) AND lower(roll_no) = lower(?)'
      )
      .get(email, roll_no) as User | undefined;

    if (!matched) {
      res.json({ user: null, notFound: true });
      return;
    }

    signSessionCookie(res, req, matched.id);
    res.json({ user: matched, notFound: false });
  });

  app.post('/api/auth/register', authRateLimiter, (req, res) => {
    const parsed = registerAccountSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: { message: formatZodError(parsed.error), code: 'VALIDATION_ERROR' },
      });
      return;
    }

    const { name, roll_no, email, university_id, role, invite_code } = parsed.data;
    const normalizedEmail = email.toLowerCase();
    const normalizedRoll = roll_no.toUpperCase();

    const uni = db.prepare('SELECT id FROM universities WHERE id = ?').get(university_id) as
      | { id: string }
      | undefined;
    if (!uni) {
      res.status(400).json({
        error: { message: 'Selected university was not found.', code: 'INVALID_UNIVERSITY' },
      });
      return;
    }

    const existing = db
      .prepare(
        'SELECT id, name, roll_no, email, university_id, role FROM users WHERE lower(email) = lower(?) AND lower(roll_no) = lower(?)'
      )
      .get(normalizedEmail, normalizedRoll) as User | undefined;

    if (existing) {
      signSessionCookie(res, req, existing.id);
      res.json({ user: existing });
      return;
    }

    const requiredInviteCode = process.env.ORGANIZER_INVITE_CODE?.trim();
    if (requiredInviteCode && role === 'organizer' && invite_code !== requiredInviteCode) {
      res.status(403).json({
        error: {
          message: 'Invalid organizer invite code.',
          code: 'INVALID_INVITE_CODE',
        },
      });
      return;
    }

    const newUser: User = {
      id: `user-${crypto.randomUUID().slice(0, 12)}`,
      name,
      roll_no: normalizedRoll,
      email: normalizedEmail,
      university_id,
      role,
    };

    db.prepare(
      'INSERT INTO users (id, name, roll_no, email, university_id, role, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
    ).run(
      newUser.id,
      newUser.name,
      newUser.roll_no,
      newUser.email,
      newUser.university_id,
      newUser.role,
      new Date().toISOString()
    );

    signSessionCookie(res, req, newUser.id);
    res.status(201).json({ user: newUser });
  });

  app.post('/api/auth/demo', authRateLimiter, (req, res) => {
    if (process.env.ENABLE_DEMO_LOGIN === 'false') {
      res.status(403).json({
        error: { message: 'Demo login is disabled.', code: 'FORBIDDEN' },
      });
      return;
    }

    const parsed = demoLoginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: { message: formatZodError(parsed.error), code: 'VALIDATION_ERROR' },
      });
      return;
    }

    const demoId = parsed.data.role === 'student' ? 'user-stu-1' : 'user-org-1';
    const user = db
      .prepare('SELECT id, name, roll_no, email, university_id, role FROM users WHERE id = ?')
      .get(demoId) as User | undefined;

    if (!user) {
      res.status(404).json({
        error: { message: 'Demo account is not seeded.', code: 'NOT_FOUND' },
      });
      return;
    }

    signSessionCookie(res, req, user.id);
    res.json({ user });
  });

  app.post('/api/auth/logout', (req, res) => {
    clearSessionCookie(res, req);
    res.json({ ok: true });
  });

  const authed = requireAuth(db);

  app.get('/api/events', authed, (req: AuthedRequest, res) => {
    const viewer = req.currentUser!;
    let list = loadEventViews(db, viewer);

    const scope = typeof req.query.scope === 'string' ? req.query.scope : '';
    const universityId =
      typeof req.query.universityId === 'string' ? req.query.universityId.trim() : '';
    const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
    const status = typeof req.query.status === 'string' ? req.query.status : '';

    if (scope === 'mine') {
      list = list.filter((e) => e.university_id === viewer.university_id);
    } else if (universityId && universityId !== 'all') {
      list = list.filter((e) => e.university_id === universityId);
    }

    if (status === 'upcoming') {
      list = list.filter((e) => !e.is_past);
    } else if (status === 'past') {
      list = list.filter((e) => e.is_past);
    }

    if (q) {
      list = list.filter(
        (e) =>
          e.title.toLowerCase().includes(q) ||
          e.venue.toLowerCase().includes(q) ||
          e.university_name.toLowerCase().includes(q)
      );
    }

    res.json(list);
  });

  app.get('/api/events/:id', authed, (req: AuthedRequest, res) => {
    const event = loadSingleEventView(db, String(req.params.id), req.currentUser!);
    res.json(event);
  });

  app.post('/api/events/:id/register', authed, (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    const eventId = String(req.params.id);

    const parsed = registerEventBodySchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({
        error: { message: formatZodError(parsed.error), code: 'VALIDATION_ERROR' },
      });
      return;
    }

    const rawDetails = parsed.data.details;
    let cleanDetails: {
      name: string;
      course: string;
      branch: string;
      roll_no: string;
    } | null = null;

    if (rawDetails !== undefined) {
      const name = rawDetails.name.trim();
      const course = rawDetails.course.trim();
      const branch = rawDetails.branch.trim();
      const roll_no = rawDetails.roll_no.trim().toUpperCase();
      if (!name || !course || !branch || !roll_no) {
        res.status(400).json({
          error: {
            message: 'Name, course, branch, and roll number are required.',
            code: 'VALIDATION_ERROR',
          },
        });
        return;
      }
      cleanDetails = { name, course, branch, roll_no };
    }

    const tx = db.transaction(() => {
      const eventRow = db
        .prepare(
          `SELECT e.id, e.university_id, e.start_at, e.capacity, e.open_to_all, uni.name AS university_name
           FROM events e
           JOIN universities uni ON uni.id = e.university_id
           WHERE e.id = ?`
        )
        .get(eventId) as
        | {
            id: string;
            university_id: string;
            start_at: string;
            capacity: number;
            open_to_all: number;
            university_name: string;
          }
        | undefined;

      if (!eventRow) {
        throw new HttpError(404, 'NOT_FOUND', 'Event not found.');
      }

      if (isPastTimestamp(eventRow.start_at)) {
        throw new HttpError(
          400,
          'EVENT_ENDED',
          'Registration is closed because this event has ended.'
        );
      }

      if (eventRow.university_id !== user.university_id && !eventRow.open_to_all) {
        throw new HttpError(
          403,
          'UNIVERSITY_RESTRICTED',
          `Only for ${eventRow.university_name} students.`
        );
      }

      const existing = db
        .prepare('SELECT status FROM registrations WHERE event_id = ? AND user_id = ?')
        .get(eventId, user.id) as { status: 'registered' | 'waitlisted' | 'cancelled' } | undefined;

      if (existing) {
        if (existing.status === 'registered' || existing.status === 'waitlisted') {
          throw new HttpError(
            409,
            'ALREADY_REGISTERED',
            'You are already registered or waitlisted for this event.'
          );
        }
        // Delete cancelled row so re-registering gets a fresh FIFO position at the end
        db.prepare('DELETE FROM registrations WHERE event_id = ? AND user_id = ?').run(
          eventId,
          user.id
        );
      }

      const regCountRow = db
        .prepare(
          "SELECT COUNT(*) AS count FROM registrations WHERE event_id = ? AND status = 'registered'"
        )
        .get(eventId) as { count: number };

      const seatsBefore = Math.max(0, eventRow.capacity - regCountRow.count);
      const nextStatus: 'registered' | 'waitlisted' =
        seatsBefore > 0 ? 'registered' : 'waitlisted';
      const createdAtSeq = nextMonotonicSeq();

      db.prepare(
        `INSERT INTO registrations (
          event_id, user_id, status, checked_in_at,
          details_name, details_course, details_branch, details_roll_no,
          created_at
        ) VALUES (?, ?, ?, NULL, ?, ?, ?, ?, ?)`
      ).run(
        eventId,
        user.id,
        nextStatus,
        cleanDetails?.name ?? null,
        cleanDetails?.course ?? null,
        cleanDetails?.branch ?? null,
        cleanDetails?.roll_no ?? null,
        createdAtSeq
      );

      const updatedEvent = loadSingleEventView(db, eventId, user);
      return {
        event: updatedEvent,
        status: nextStatus,
        gotLastSeat: nextStatus === 'registered' && seatsBefore === 1,
        waitlistPosition: updatedEvent.user_waitlist_position,
      };
    });

    const result = tx.immediate();
    res.json(result);
  });

  app.post('/api/events/:id/cancel', authed, (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    const eventId = String(req.params.id);

    const tx = db.transaction(() => {
      const eventExists = db.prepare('SELECT id FROM events WHERE id = ?').get(eventId) as
        | { id: string }
        | undefined;
      if (!eventExists) {
        throw new HttpError(404, 'NOT_FOUND', 'Event not found.');
      }

      const activeReg = db
        .prepare(
          "SELECT status FROM registrations WHERE event_id = ? AND user_id = ? AND status IN ('registered', 'waitlisted')"
        )
        .get(eventId, user.id) as { status: 'registered' | 'waitlisted' } | undefined;

      if (!activeReg) {
        throw new HttpError(404, 'NOT_FOUND', 'Active registration not found.');
      }

      const wasRegistered = activeReg.status === 'registered';
      db.prepare(
        "UPDATE registrations SET status = 'cancelled', checked_in_at = NULL WHERE event_id = ? AND user_id = ?"
      ).run(eventId, user.id);

      let promotedUserName: string | null = null;
      if (wasRegistered) {
        const nextWaitlisted = db
          .prepare(
            `SELECT r.user_id, u.name
             FROM registrations r
             JOIN users u ON u.id = r.user_id
             WHERE r.event_id = ? AND r.status = 'waitlisted'
             ORDER BY r.created_at ASC, r.rowid ASC
             LIMIT 1`
          )
          .get(eventId) as { user_id: string; name: string } | undefined;

        if (nextWaitlisted) {
          db.prepare(
            "UPDATE registrations SET status = 'registered', checked_in_at = NULL WHERE event_id = ? AND user_id = ?"
          ).run(eventId, nextWaitlisted.user_id);
          promotedUserName = nextWaitlisted.name;
        }
      }

      return {
        event: loadSingleEventView(db, eventId, user),
        promotedUserName,
      };
    });

    const result = tx.immediate();
    res.json(result);
  });

  app.get('/api/events/:id/attendees', authed, (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    if (user.role !== 'organizer') {
      res.status(403).json({
        error: { message: 'Only organizers can view event attendees.', code: 'FORBIDDEN' },
      });
      return;
    }

    const eventId = String(req.params.id);
    const eventRow = db
      .prepare('SELECT id, university_id FROM events WHERE id = ?')
      .get(eventId) as { id: string; university_id: string } | undefined;

    if (!eventRow) {
      res.status(404).json({ error: { message: 'Event not found.', code: 'NOT_FOUND' } });
      return;
    }

    if (eventRow.university_id !== user.university_id) {
      res.status(403).json({
        error: {
          message: 'You can only manage events for your own university.',
          code: 'FORBIDDEN',
        },
      });
      return;
    }

    const rows = db
      .prepare(
        `SELECT
          r.event_id,
          r.user_id,
          r.status,
          r.checked_in_at,
          r.details_name,
          r.details_course,
          r.details_branch,
          r.details_roll_no,
          u.id AS u_id,
          u.name AS u_name,
          u.roll_no AS u_roll_no,
          u.email AS u_email,
          u.university_id AS u_university_id,
          u.role AS u_role,
          uni.name AS u_university_name
        FROM registrations r
        JOIN users u ON u.id = r.user_id
        JOIN universities uni ON uni.id = u.university_id
        WHERE r.event_id = ? AND r.status IN ('registered', 'waitlisted')
        ORDER BY r.created_at ASC, r.rowid ASC`
      )
      .all(eventId) as Array<
      RawRegistrationRow & {
        u_id: string;
        u_name: string;
        u_roll_no: string;
        u_email: string;
        u_university_id: string;
        u_role: 'student' | 'organizer';
        u_university_name: string;
      }
    >;

    const registered: AttendeeDetail[] = [];
    const waitlisted: AttendeeDetail[] = [];

    for (const row of rows) {
      const detail: AttendeeDetail = {
        registration: mapRegistrationRow(row),
        user: {
          id: row.u_id,
          name: row.u_name,
          roll_no: row.u_roll_no,
          email: row.u_email,
          university_id: row.u_university_id,
          role: row.u_role,
        },
        university_name: row.u_university_name,
        waitlist_position: row.status === 'waitlisted' ? waitlisted.length + 1 : null,
      };
      if (row.status === 'registered') {
        registered.push(detail);
      } else {
        waitlisted.push(detail);
      }
    }

    res.json({ registered, waitlisted });
  });

  app.post('/api/events/:id/checkin', authed, (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    if (user.role !== 'organizer') {
      res.status(403).json({
        error: { message: 'Only organizers can check attendees in.', code: 'FORBIDDEN' },
      });
      return;
    }

    const parsed = checkInBodySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: { message: formatZodError(parsed.error), code: 'VALIDATION_ERROR' },
      });
      return;
    }

    const eventId = String(req.params.id);
    const targetUserId = parsed.data.userId;

    const tx = db.transaction(() => {
      const eventRow = db
        .prepare('SELECT id, university_id FROM events WHERE id = ?')
        .get(eventId) as { id: string; university_id: string } | undefined;

      if (!eventRow) {
        throw new HttpError(404, 'NOT_FOUND', 'Event not found.');
      }
      if (eventRow.university_id !== user.university_id) {
        throw new HttpError(
          403,
          'FORBIDDEN',
          'You can only manage events for your own university.'
        );
      }

      const regRow = db
        .prepare(
          `SELECT event_id, user_id, status, checked_in_at, details_name, details_course, details_branch, details_roll_no
           FROM registrations
           WHERE event_id = ? AND user_id = ? AND status = 'registered'`
        )
        .get(eventId, targetUserId) as RawRegistrationRow | undefined;

      if (!regRow) {
        throw new HttpError(400, 'NOT_REGISTERED', 'Only registered attendees can be checked in.');
      }

      const checkedInAt = new Date().toISOString();
      db.prepare(
        'UPDATE registrations SET checked_in_at = ? WHERE event_id = ? AND user_id = ?'
      ).run(checkedInAt, eventId, targetUserId);

      regRow.checked_in_at = checkedInAt;
      return mapRegistrationRow(regRow);
    });

    res.json(tx.immediate());
  });

  app.post('/api/events/:id/undo-checkin', authed, (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    if (user.role !== 'organizer') {
      res.status(403).json({
        error: { message: 'Only organizers can update check-in status.', code: 'FORBIDDEN' },
      });
      return;
    }

    const parsed = checkInBodySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: { message: formatZodError(parsed.error), code: 'VALIDATION_ERROR' },
      });
      return;
    }

    const eventId = String(req.params.id);
    const targetUserId = parsed.data.userId;

    const tx = db.transaction(() => {
      const eventRow = db
        .prepare('SELECT id, university_id FROM events WHERE id = ?')
        .get(eventId) as { id: string; university_id: string } | undefined;

      if (!eventRow) {
        throw new HttpError(404, 'NOT_FOUND', 'Event not found.');
      }
      if (eventRow.university_id !== user.university_id) {
        throw new HttpError(
          403,
          'FORBIDDEN',
          'You can only manage events for your own university.'
        );
      }

      const regRow = db
        .prepare(
          `SELECT event_id, user_id, status, checked_in_at, details_name, details_course, details_branch, details_roll_no
           FROM registrations
           WHERE event_id = ? AND user_id = ? AND status = 'registered'`
        )
        .get(eventId, targetUserId) as RawRegistrationRow | undefined;

      if (!regRow) {
        throw new HttpError(404, 'NOT_FOUND', 'Registered attendee not found.');
      }

      db.prepare(
        'UPDATE registrations SET checked_in_at = NULL WHERE event_id = ? AND user_id = ?'
      ).run(eventId, targetUserId);

      regRow.checked_in_at = null;
      return mapRegistrationRow(regRow);
    });

    res.json(tx.immediate());
  });

  app.post('/api/events', authed, (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    if (user.role !== 'organizer') {
      res.status(403).json({
        error: { message: 'Only organizers can create events.', code: 'FORBIDDEN' },
      });
      return;
    }

    const parsed = eventPayloadSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: { message: formatZodError(parsed.error), code: 'VALIDATION_ERROR' },
      });
      return;
    }

    const title = parsed.data.title.trim();
    const venue = parsed.data.venue.trim();
    const capacity = parsed.data.capacity;
    const parsedDate = new Date(parsed.data.start_at);

    if (!title || !venue) {
      res.status(400).json({
        error: { message: 'Title and venue are required.', code: 'VALIDATION_ERROR' },
      });
      return;
    }
    if (!Number.isFinite(capacity) || capacity < 1) {
      res.status(400).json({
        error: { message: 'Capacity must be at least 1.', code: 'VALIDATION_ERROR' },
      });
      return;
    }
    if (Number.isNaN(parsedDate.getTime()) || parsedDate.getTime() < Date.now()) {
      res.status(400).json({
        error: {
          message: 'Event date and time must be in the future.',
          code: 'VALIDATION_ERROR',
        },
      });
      return;
    }

    const eventId = `evt-${crypto.randomUUID().slice(0, 8)}`;
    const cleanCapacity = Math.floor(capacity);
    const openToAll = parsed.data.open_to_all ? 1 : 0;
    const description =
      parsed.data.description?.trim() || `Join us at ${venue} for ${title}.`;
    const imageUrl = resolveEventImage(title, parsed.data.image_url?.trim() || undefined);

    db.prepare(
      `INSERT INTO events (
        id, organizer_id, university_id, title, venue, start_at, capacity,
        open_to_all, description, image_url, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      eventId,
      user.id,
      user.university_id,
      title,
      venue,
      parsedDate.toISOString(),
      cleanCapacity,
      openToAll,
      description,
      imageUrl,
      new Date().toISOString()
    );

    const created = loadSingleEventView(db, eventId, user);
    res.status(201).json(created);
  });

  app.put('/api/events/:id', authed, (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    if (user.role !== 'organizer') {
      res.status(403).json({
        error: { message: 'Only organizers can edit events.', code: 'FORBIDDEN' },
      });
      return;
    }

    const parsed = eventPayloadSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: { message: formatZodError(parsed.error), code: 'VALIDATION_ERROR' },
      });
      return;
    }

    const eventId = String(req.params.id);
    const title = parsed.data.title.trim();
    const venue = parsed.data.venue.trim();
    const capacity = parsed.data.capacity;
    const parsedDate = new Date(parsed.data.start_at);

    if (!title || !venue) {
      res.status(400).json({
        error: { message: 'Title and venue are required.', code: 'VALIDATION_ERROR' },
      });
      return;
    }

    const tx = db.transaction(() => {
      const existing = db
        .prepare('SELECT id, university_id, description, image_url FROM events WHERE id = ?')
        .get(eventId) as
        | { id: string; university_id: string; description: string | null; image_url: string | null }
        | undefined;

      if (!existing) {
        throw new HttpError(404, 'NOT_FOUND', 'Event not found.');
      }

      if (existing.university_id !== user.university_id) {
        throw new HttpError(
          403,
          'FORBIDDEN',
          'You can only manage events for your own university.'
        );
      }

      const regCountRow = db
        .prepare(
          "SELECT COUNT(*) AS count FROM registrations WHERE event_id = ? AND status = 'registered'"
        )
        .get(eventId) as { count: number };
      const registeredCount = regCountRow.count;

      if (!Number.isFinite(capacity) || capacity < 1) {
        throw new HttpError(400, 'VALIDATION_ERROR', 'Capacity must be at least 1.');
      }
      if (Math.floor(capacity) < registeredCount) {
        throw new HttpError(
          400,
          'VALIDATION_ERROR',
          `Capacity cannot go below the current registered count (${registeredCount}).`
        );
      }
      if (Number.isNaN(parsedDate.getTime()) || parsedDate.getTime() < Date.now()) {
        throw new HttpError(
          400,
          'VALIDATION_ERROR',
          'Event date and time must be in the future.'
        );
      }

      const cleanCapacity = Math.floor(capacity);
      const description = parsed.data.description?.trim() || existing.description;
      const imageUrl = parsed.data.image_url?.trim() || existing.image_url;

      db.prepare(
        `UPDATE events
         SET title = ?, venue = ?, start_at = ?, capacity = ?, open_to_all = ?, description = ?, image_url = ?
         WHERE id = ?`
      ).run(
        title,
        venue,
        parsedDate.toISOString(),
        cleanCapacity,
        parsed.data.open_to_all ? 1 : 0,
        description,
        imageUrl,
        eventId
      );

      const seatsLeft = Math.max(0, cleanCapacity - registeredCount);
      if (seatsLeft > 0) {
        const toPromote = db
          .prepare(
            `SELECT user_id FROM registrations
             WHERE event_id = ? AND status = 'waitlisted'
             ORDER BY created_at ASC, rowid ASC
             LIMIT ?`
          )
          .all(eventId, seatsLeft) as Array<{ user_id: string }>;

        const promoteStmt = db.prepare(
          "UPDATE registrations SET status = 'registered', checked_in_at = NULL WHERE event_id = ? AND user_id = ?"
        );
        for (const row of toPromote) {
          promoteStmt.run(eventId, row.user_id);
        }
      }

      return loadSingleEventView(db, eventId, user);
    });

    res.json(tx.immediate());
  });

  app.post('/api/ai/description', authed, async (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    if (user.role !== 'organizer') {
      res.status(403).json({
        error: { message: 'Only organizers can draft event descriptions.', code: 'FORBIDDEN' },
      });
      return;
    }

    const parsed = aiDescriptionSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({
        error: { message: formatZodError(parsed.error), code: 'VALIDATION_ERROR' },
      });
      return;
    }

    const draft = await draftEventDescription(user.id, parsed.data.title, parsed.data.venue);
    if (draft.rateLimited || !draft.result) {
      res.status(429).json({
        error: {
          message: 'Too many AI draft requests. Please wait a minute and try again.',
          code: 'RATE_LIMITED',
        },
      });
      return;
    }

    res.json(draft.result);
  });

  // Ensure unknown /api/* paths return clean JSON 404
  app.use('/api', (_req, res) => {
    res.status(404).json({
      error: { message: 'API endpoint not found.', code: 'NOT_FOUND' },
    });
  });

  // In production, serve built Vite frontend from dist/ with SPA fallback
  if (options.staticDir && fs.existsSync(options.staticDir)) {
    const indexHtml = path.join(options.staticDir, 'index.html');
    app.use(express.static(options.staticDir));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api')) {
        next();
        return;
      }
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
        return;
      }
      next();
    });
  }

  // Global error handler — always return clean JSON errors without stack traces
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof HttpError) {
      res.status(err.status).json({
        error: {
          message: err.message,
          code: err.code,
        },
      });
      return;
    }

    if (err instanceof SyntaxError && 'status' in err) {
      res.status(400).json({
        error: {
          message: 'Malformed JSON request body.',
          code: 'BAD_JSON',
        },
      });
      return;
    }

    console.error('Unhandled server error:', err instanceof Error ? err.message : 'unknown error');
    res.status(500).json({
      error: {
        message: 'An unexpected server error occurred.',
        code: 'INTERNAL_ERROR',
      },
    });
  });

  return app;
}
