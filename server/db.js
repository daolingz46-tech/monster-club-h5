import { validateContent } from '../src/content/schema.js';
import { HttpError } from './http.js';
import { publicContent } from './public-content.js';

export const timestamp = () => new Date().toISOString();

export function initializeDatabase(db, defaults) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS site_versions (
      slot TEXT PRIMARY KEY CHECK (slot IN ('draft', 'published')),
      contents TEXT NOT NULL,
      version INTEGER NOT NULL,
      updated_at TEXT NOT NULL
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

    CREATE TABLE IF NOT EXISTS order_workflow (
      order_id TEXT PRIMARY KEY REFERENCES orders(id),
      paid_at TEXT,
      accepted_marked_at TEXT
    ) STRICT;

    CREATE TABLE IF NOT EXISTS order_proofs (
      order_id TEXT NOT NULL REFERENCES orders(id),
      kind TEXT NOT NULL CHECK (kind IN ('payment', 'acceptance')),
      mime_type TEXT NOT NULL,
      size INTEGER NOT NULL CHECK (size > 0),
      uploaded_at TEXT NOT NULL,
      PRIMARY KEY (order_id, kind)
    ) STRICT;

    CREATE TABLE IF NOT EXISTS order_proof_parts (
      order_id TEXT NOT NULL,
      kind TEXT NOT NULL,
      position INTEGER NOT NULL,
      data BLOB NOT NULL,
      PRIMARY KEY (order_id, kind, position),
      FOREIGN KEY (order_id, kind) REFERENCES order_proofs(order_id, kind) ON DELETE CASCADE
    ) STRICT;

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

  transaction(db, () => {
    if (db.prepare('SELECT 1 FROM site_versions LIMIT 1').get()) return;
    const previousTable = db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'site'").get();
    const previous = previousTable ? db.prepare('SELECT * FROM site WHERE id = 1').get() : undefined;
    const insert = db.prepare('INSERT INTO site_versions (slot, contents, version, updated_at) VALUES (?, ?, ?, ?)');
    if (previous) {
      insert.run('draft', previous.draft, previous.draft_version, previous.edited_at);
      insert.run('published', previous.published, previous.release_version, previous.published_at);
    } else {
      const initial = JSON.stringify(publicContent(defaults()));
      const time = timestamp();
      insert.run('draft', initial, 1, time);
      insert.run('published', initial, 1, time);
    }
  });
  const now = Date.now();
  db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(now);
  db.prepare('DELETE FROM otp WHERE expires_at <= ?').run(now);
}

export function transaction(db, operation) {
  if (db.transactionSync) return db.transactionSync(operation);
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
  return db.prepare("SELECT contents AS published, version AS release_version, updated_at AS published_at FROM site_versions WHERE slot = 'published'").get();
}

export function publishedTag(db) {
  const release = db.prepare("SELECT version, updated_at FROM site_versions WHERE slot = 'published'").get();
  return siteTag(release.version, release.updated_at);
}

export const siteTag = (version, publishedAt) => `"site-${version}-${Date.parse(publishedAt)}"`;

export function matchingSiteTag(value, tag) {
  return value?.split(',').some(candidate => {
    const normalized = candidate.trim().replace(/^W\//, '');
    return normalized === tag || normalized === '*';
  });
}

function siteVersions(db) {
  return db.prepare(`SELECT draft.contents AS draft, live.contents AS published, draft.version AS draft_version,
    live.version AS release_version, draft.updated_at AS edited_at, live.updated_at AS published_at
    FROM site_versions AS draft JOIN site_versions AS live ON live.slot = 'published' WHERE draft.slot = 'draft'`).get();
}

export function adminSite(db) {
  const row = siteVersions(db);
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
  return transaction(db, () => {
    const changed = db.prepare("UPDATE site_versions SET contents = ?, version = version + 1, updated_at = ? WHERE slot = 'draft' AND version = ?")
      .run(next, timestamp(), input.version);
    if (!changed.changes) throw new HttpError(409, '后台已有更新。请先载入最新的服务器草稿。', 'stale_content');
    return adminSite(db);
  });
}

export function publishDraft(db, version) {
  return transaction(db, () => {
    const row = siteVersions(db);
    if (row.draft_version !== version) throw new HttpError(409, '后台已有更新。请先载入最新的服务器草稿。', 'stale_content');
    if (row.draft !== row.published) {
      db.prepare("UPDATE site_versions SET contents = ?, version = version + 1, updated_at = ? WHERE slot = 'published'").run(row.draft, timestamp());
    }
    return adminSite(db);
  });
}
