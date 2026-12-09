import crypto from 'node:crypto';
import type Database from 'better-sqlite3';
import type { CookieOptions, NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import type { User } from '../src/types';

export const SESSION_COOKIE_NAME = 'campuspulse_session';

const FALLBACK_JWT_SECRET = crypto.randomBytes(32).toString('hex');
let warnedMissingSecret = false;

function getJwtSecret(): string {
  const configured = process.env.JWT_SECRET?.trim();
  if (configured) return configured;

  if (process.env.NODE_ENV === 'production' && !warnedMissingSecret) {
    warnedMissingSecret = true;
    console.warn(
      'Warning: JWT_SECRET is not set in production. Using an ephemeral process secret; sessions will reset on restart.'
    );
  }
  return FALLBACK_JWT_SECRET;
}

interface SessionPayload {
  sub: string;
}

export interface AuthedRequest extends Request {
  currentUser?: User;
}

export function isHttpsRequest(req: Request): boolean {
  if (req.secure) return true;
  const protoHeader = req.headers['x-forwarded-proto'];
  if (typeof protoHeader === 'string') {
    return protoHeader.split(',')[0].trim().toLowerCase() === 'https';
  }
  return false;
}

export function getSessionCookieOptions(req: Request): CookieOptions {
  const https = isHttpsRequest(req);
  if (https) {
    return {
      httpOnly: true,
      path: '/',
      maxAge: 7 * 24 * 60 * 60 * 1000,
      sameSite: 'none',
      secure: true,
      partitioned: true,
    } as CookieOptions;
  }

  return {
    httpOnly: true,
    path: '/',
    maxAge: 7 * 24 * 60 * 60 * 1000,
    sameSite: 'lax',
    secure: false,
  };
}

export function signSessionCookie(res: Response, req: Request, userId: string): void {
  const token = jwt.sign({ sub: userId } satisfies SessionPayload, getJwtSecret(), {
    expiresIn: '7d',
  });
  res.cookie(SESSION_COOKIE_NAME, token, getSessionCookieOptions(req));
}

export function clearSessionCookie(res: Response, req: Request): void {
  const opts = getSessionCookieOptions(req);
  res.clearCookie(SESSION_COOKIE_NAME, {
    httpOnly: opts.httpOnly,
    path: opts.path,
    sameSite: opts.sameSite,
    secure: opts.secure,
    ...(opts.secure ? { partitioned: true } : {}),
  } as CookieOptions);
}

export function resolveSessionUser(db: Database.Database, req: Request): User | null {
  const token = req.cookies?.[SESSION_COOKIE_NAME];
  if (typeof token !== 'string' || !token) return null;

  try {
    const decoded = jwt.verify(token, getJwtSecret()) as jwt.JwtPayload | string;
    if (typeof decoded === 'string' || typeof decoded.sub !== 'string' || !decoded.sub) {
      return null;
    }

    const row = db
      .prepare('SELECT id, name, roll_no, email, university_id, role FROM users WHERE id = ?')
      .get(decoded.sub) as User | undefined;
    return row ?? null;
  } catch {
    return null;
  }
}

export function requireAuth(db: Database.Database) {
  return (req: AuthedRequest, res: Response, next: NextFunction): void => {
    const user = resolveSessionUser(db, req);
    if (!user) {
      res.status(401).json({
        error: {
          message: 'Please sign in to continue.',
          code: 'UNAUTHORIZED',
        },
      });
      return;
    }
    req.currentUser = user;
    next();
  };
}

export function csrfOriginGuard(req: Request, res: Response, next: NextFunction): void {
  const method = req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
    next();
    return;
  }

  // Browser client requests explicitly attach X-Requested-With: CampusPulse
  if (req.headers['x-requested-with'] === 'CampusPulse') {
    next();
    return;
  }

  const originHeader = req.headers.origin;
  const refererHeader = req.headers.referer;

  // Non-browser clients (CLI, integration tests) without Origin/Referer headers are allowed
  if (!originHeader && !refererHeader) {
    next();
    return;
  }

  const expectedHost = String(req.headers['x-forwarded-host'] || req.headers.host || '')
    .split(',')[0]
    .trim()
    .toLowerCase();

  try {
    const sourceUrl = new URL(originHeader || refererHeader!);
    if (expectedHost && sourceUrl.host.toLowerCase() === expectedHost) {
      next();
      return;
    }
  } catch {
    // Invalid Origin/Referer header falls through to 403
  }

  res.status(403).json({
    error: {
      message: 'Cross-site request blocked.',
      code: 'CSRF_BLOCKED',
    },
  });
}
