import { transaction } from '../server/db.js';
import { bytes, HttpError } from '../server/http.js';
import { imageTypes, maxImageBytes, mediaName } from '../server/media.js';

const chunkSize = 2 * 1024 * 1024;

export function durableMedia(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS media_files (name TEXT PRIMARY KEY, size INTEGER NOT NULL) STRICT;
    CREATE TABLE IF NOT EXISTS media_parts (
      name TEXT NOT NULL REFERENCES media_files(name),
      position INTEGER NOT NULL,
      data BLOB NOT NULL,
      PRIMARY KEY (name, position)
    ) STRICT;
  `);
  const find = db.prepare('SELECT size FROM media_files WHERE name = ?');
  const readPart = db.prepare('SELECT data FROM media_parts WHERE name = ? AND position = ?');

  async function upload(request) {
    const data = await bytes(request, maxImageBytes);
    const name = mediaName(data);
    transaction(db, () => {
      if (find.get(name)) return;
      db.prepare('INSERT INTO media_files VALUES (?, ?)').run(name, data.length);
      const insert = db.prepare('INSERT INTO media_parts VALUES (?, ?, ?)');
      for (let offset = 0, position = 0; offset < data.length; offset += chunkSize, position++) {
        const first = data.byteOffset + offset;
        const end = data.byteOffset + Math.min(offset + chunkSize, data.length);
        insert.run(name, position, data.buffer.slice(first, end));
      }
    });
    return { url: `/media/uploads/${name}` };
  }

  function serve(request, name) {
    if (request.method !== 'GET' && request.method !== 'HEAD') throw new HttpError(405, '此地址只支持读取。');
    const file = find.get(name);
    if (!file) throw new HttpError(404, '图片不存在。');
    let position = 0;
    const count = Math.ceil(file.size / chunkSize);
    const body = request.method === 'GET' ? new ReadableStream({
      pull(controller) {
        const part = readPart.get(name, position++);
        controller.enqueue(new Uint8Array(part.data));
        if (position === count) controller.close();
      },
    }) : null;
    return new Response(body, { headers: {
      'Cache-Control': 'public, max-age=31536000, immutable',
      'Content-Type': imageTypes[name.split('.').pop()],
      'Content-Length': file.size,
      'X-Content-Type-Options': 'nosniff',
    } });
  }

  return { upload, serve };
}
