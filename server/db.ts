import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';

export function resolveDatabasePath(customPath?: string): string {
  const raw = customPath ?? process.env.DATABASE_PATH ?? './data/campuspulse.db';
  if (raw === ':memory:') return raw;
  return path.resolve(process.cwd(), raw);
}

export function initSchema(db: Database.Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS universities (
      id TEXT PRIMARY KEY,
      name TEXT UNIQUE NOT NULL
    );

    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      roll_no TEXT NOT NULL,
      email TEXT NOT NULL,
      university_id TEXT NOT NULL REFERENCES universities(id),
      role TEXT NOT NULL CHECK (role IN ('student', 'organizer')),
      created_at TEXT NOT NULL
    );

    CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email_roll
      ON users(lower(email), lower(roll_no));

    CREATE TABLE IF NOT EXISTS events (
      id TEXT PRIMARY KEY,
      organizer_id TEXT NOT NULL REFERENCES users(id),
      university_id TEXT NOT NULL REFERENCES universities(id),
      title TEXT NOT NULL,
      venue TEXT NOT NULL,
      start_at TEXT NOT NULL,
      capacity INTEGER NOT NULL CHECK (capacity >= 1),
      open_to_all INTEGER NOT NULL DEFAULT 0 CHECK (open_to_all IN (0, 1)),
      description TEXT,
      image_url TEXT,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_events_uni_start
      ON events(university_id, start_at);

    CREATE TABLE IF NOT EXISTS registrations (
      event_id TEXT NOT NULL REFERENCES events(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      status TEXT NOT NULL CHECK (status IN ('registered', 'waitlisted', 'cancelled')),
      checked_in_at TEXT NULL,
      details_name TEXT,
      details_course TEXT,
      details_branch TEXT,
      details_roll_no TEXT,
      created_at INTEGER NOT NULL,
      PRIMARY KEY (event_id, user_id)
    );

    CREATE INDEX IF NOT EXISTS idx_registrations_event_status
      ON registrations(event_id, status);
  `);
}

export function createDatabase(customPath?: string): Database.Database {
  const dbPath = resolveDatabasePath(customPath);
  if (dbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }

  const db = new Database(dbPath);
  if (dbPath !== ':memory:') {
    db.pragma('journal_mode = WAL');
  }
  db.pragma('foreign_keys = ON');
  initSchema(db);
  return db;
}
