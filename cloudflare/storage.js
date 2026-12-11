import { HttpError } from '../server/http.js';

export function sqliteAdapter(storage) {
  const { sql } = storage;
  const sqliteValue = value => ArrayBuffer.isView(value) ? value.buffer.slice(value.byteOffset, value.byteOffset + value.byteLength) : value;
  return {
    exec: query => sql.exec(query),
    transactionSync: operation => storage.transactionSync(operation),
    prepare(query) {
      const exec = (...values) => sql.exec(query, ...values.map(sqliteValue));
      return {
        all: (...values) => exec(...values).toArray(),
        get: (...values) => exec(...values).toArray()[0],
        run: (...values) => {
          exec(...values).toArray();
          return sql.exec('SELECT changes() AS changes, last_insert_rowid() AS lastInsertRowid').one();
        },
      };
    },
  };
}

export function durableRateLimiter(db) {
  db.exec(`CREATE TABLE IF NOT EXISTS request_limits (
    bucket TEXT PRIMARY KEY, hits INTEGER NOT NULL, expires_at INTEGER NOT NULL
  ) STRICT`);
  const increment = db.prepare(`INSERT INTO request_limits (bucket, hits, expires_at) VALUES (?, 1, ?)
    ON CONFLICT(bucket) DO UPDATE SET
      hits = CASE WHEN expires_at <= ? THEN 1 ELSE hits + 1 END,
      expires_at = CASE WHEN expires_at <= ? THEN excluded.expires_at ELSE expires_at END
    WHERE expires_at <= ? OR hits < ? RETURNING hits`);
  let cleanAfter = 0;
  return (bucket, maximum, interval) => {
    const now = Date.now();
    if (now >= cleanAfter) {
      db.prepare('DELETE FROM request_limits WHERE expires_at <= ?').run(now);
      cleanAfter = now + 60_000;
    }
    if (!increment.get(bucket, now + interval, now, now, now, maximum)) {
      throw new HttpError(429, '操作过于频繁，请稍后重试。');
    }
  };
}
