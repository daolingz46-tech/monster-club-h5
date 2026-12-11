import { mkdirSync, readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { join } from 'node:path';
import { validateContent } from '../src/content/schema.js';
import { HttpError } from './http.js';
import { publicContent } from './public-content.js';

export const timestamp = () => new Date().toISOString();

export function openDatabase(directory) {
  mkdirSync(directory, { recursive: true, mode: 0o700 });
  const db = new DatabaseSync(join(directory, 'storefront.sqlite'));
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    PRAGMA busy_timeout = 5000;

    CREATE TABLE IF NOT EXISTS site (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      draft TEXT NOT NULL,
      published TEXT NOT NULL,
      draft_version INTEGER NOT NULL,
      release_version INTEGER NOT NULL,
      edited_at TEXT NOT NULL,
      published_at TEXT NOT NULL
    ) STRICT;

    CREATE TABLE IF NOT EXISTS admin (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      username TEXT NOT NULL,
      salt TEXT NOT NULL,
      password_hash TEXT NOT NULL
    ) STRICT;

    CREATE TABLE IF NOT EXISTS customers (
      id TEXT PRIMARY KEY,
      phone TEXT UNIQUE,
      created_at TEXT NOT NULL
    ) STRICT;

    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      role TEXT NOT NULL CHECK (role IN ('admin', 'customer')),
      subject TEXT NOT NULL,
      expires_at INTEGER NOT NULL
    ) STRICT;
    CREATE INDEX IF NOT EXISTS sessions_expiry ON sessions(expires_at);
    CREATE INDEX IF NOT EXISTS sessions_subject ON sessions(role, subject);

    CREATE TABLE IF NOT EXISTS otp (
      phone TEXT PRIMARY KEY,
      digest TEXT NOT NULL,
      issued_at INTEGER NOT NULL,
      expires_at INTEGER NOT NULL,
      attempts INTEGER NOT NULL
    ) STRICT;

    CREATE TABLE IF NOT EXISTS orders (
      id TEXT PRIMARY KEY,
      buyer_id TEXT NOT NULL REFERENCES customers(id),
      request_id TEXT NOT NULL,
      contents TEXT NOT NULL,
      status TEXT NOT NULL,
      assignee_id TEXT NOT NULL DEFAULT '',
      assignee_name TEXT NOT NULL DEFAULT '',
      version INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      UNIQUE (buyer_id, request_id)
    ) STRICT;
    CREATE INDEX IF NOT EXISTS order_owner ON orders(buyer_id, created_at);
    CREATE INDEX IF NOT EXISTS order_status ON orders(status, created_at);

    CREATE TABLE IF NOT EXISTS messages (
      id INTEGER PRIMARY KEY,
      order_id TEXT NOT NULL REFERENCES orders(id),
      sender TEXT NOT NULL CHECK (sender IN ('customer', 'staff', 'system')),
      body TEXT NOT NULL,
      created_at TEXT NOT NULL
    ) STRICT;
    CREATE INDEX IF NOT EXISTS message_order ON messages(order_id, id);

    CREATE TABLE IF NOT EXISTS feedback (
      id TEXT PRIMARY KEY,
      buyer_id TEXT NOT NULL REFERENCES customers(id),
      order_id TEXT REFERENCES orders(id),
      body TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'new',
      reply TEXT NOT NULL DEFAULT '',
      version INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    ) STRICT;
    CREATE INDEX IF NOT EXISTS feedback_owner ON feedback(buyer_id, created_at);
    CREATE INDEX IF NOT EXISTS feedback_status ON feedback(status, created_at);
  `);

  if (!db.prepare('SELECT 1 FROM site WHERE id = 1').get()) {
    const defaults = JSON.stringify(publicContent(JSON.parse(readFileSync(new URL('../src/content/site.json', import.meta.url), 'utf8'))));
    const time = timestamp();
    db.prepare('INSERT OR IGNORE INTO site VALUES (1, ?, ?, 1, 1, ?, ?)').run(defaults, defaults, time, time);
  }
  db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(Date.now());
  db.prepare('DELETE FROM otp WHERE expires_at <= ?').run(Date.now());
  return db;
}

export function transaction(db, operation) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = operation();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

export function publishedSite(db) {
  return db.prepare('SELECT published, release_version, published_at FROM site WHERE id = 1').get();
}

export function adminSite(db) {
  const row = db.prepare('SELECT * FROM site WHERE id = 1').get();
  return {
    draft: validateContent(JSON.parse(row.draft)),
    version: row.draft_version,
    publishedRevision: row.release_version,
    draftUnpublished: row.draft !== row.published,
    editedAt: row.edited_at,
    publishedAt: row.published_at,
  };
}

export function replaceDraft(db, input) {
  let next;
  try {
    next = JSON.stringify(publicContent(input.draft));
  } catch (error) {
    throw new HttpError(422, error.message.slice(0, 260));
  }
  if (!Number.isSafeInteger(input.version) || input.version < 1) throw new HttpError(422, '配置版本不正确。');
  const changed = db.prepare('UPDATE site SET draft = ?, draft_version = draft_version + 1, edited_at = ? WHERE id = 1 AND draft_version = ?')
    .run(next, timestamp(), input.version);
  if (!changed.changes) throw new HttpError(409, '后台已有更新。请先载入最新的服务器草稿。', 'stale_content');
  return adminSite(db);
}

export function publishDraft(db, version) {
  return transaction(db, () => {
    const row = db.prepare('SELECT * FROM site WHERE id = 1').get();
    if (row.draft_version !== version) throw new HttpError(409, '后台已有更新。请先载入最新的服务器草稿。', 'stale_content');
    if (row.draft !== row.published) db.prepare('UPDATE site SET published = draft, release_version = release_version + 1, published_at = ? WHERE id = 1').run(timestamp());
    return adminSite(db);
  });
}
