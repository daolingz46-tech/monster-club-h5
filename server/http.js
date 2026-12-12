import { isIP } from 'node:net';

export class HttpError extends Error {
  constructor(status, message, code = '') {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function securityHeaders(socketOrigin) {
  const connect = socketOrigin ? `; connect-src 'self' ${socketOrigin}` : '';
  return {
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    'Content-Security-Policy': `default-src 'self'; img-src 'self' https: data:; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'${connect}`,
  };
}

export function storefrontHtml(html, transport, preload = true) {
  const live = transport ? `<meta name="club-live-updates" content="${transport}" />` : '';
  const hint = preload ? '<link rel="preload" href="/api/site-config" as="fetch" crossorigin />' : '';
  return html.replace('<head>', `<head>
    <meta name="club-backend" content="enabled" />${live}
    ${hint}`);
}

export function clientAddress(request, clientIpHeader) {
  const socketAddress = request.socket.remoteAddress ?? '';
  if (clientIpHeader && ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(socketAddress)) {
    const forwarded = request.headers[clientIpHeader];
    if (typeof forwarded === 'string' && isIP(forwarded)) return forwarded;
  }
  return socketAddress;
}

export function text(value, label, max, { optional = false } = {}) {
  if (optional && (value === undefined || value === null)) return '';
  if (typeof value !== 'string') throw new HttpError(422, `${label}格式不正确。`);
  const trimmed = value.trim();
  if (trimmed.length > max || (!optional && !trimmed)) throw new HttpError(422, `请填写有效的${label}，最多 ${max} 个字符。`);
  return trimmed;
}

export function bytes(request, limit) {
  if (Number(request.headers['content-length']) > limit) {
    request.resume();
    return Promise.reject(new HttpError(413, '上传内容超过大小限制。'));
  }
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    request.on('data', chunk => {
      size += chunk.length;
      if (size <= limit) chunks.push(chunk);
      else chunks.length = 0;
    });
    request.once('end', () => {
      if (size > limit) reject(new HttpError(413, '上传内容超过大小限制。'));
      else resolve(Buffer.concat(chunks));
    });
    request.once('error', reject);
  });
}

export async function requestJson(request, limit = 32 * 1024) {
  if (request.headers['content-type']?.split(';')[0].trim().toLowerCase() !== 'application/json') {
    throw new HttpError(415, '请求须使用 JSON 格式。');
  }
  try {
    const value = JSON.parse((await bytes(request, limit)).toString('utf8'));
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error();
    return value;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw new HttpError(400, '请求内容不是有效的 JSON 对象。');
  }
}

export function sendJson(response, data, status = 200, headers = {}) {
  response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...headers,
  });
  response.end(JSON.stringify(data));
}

export function pageFrom(search) {
  const page = Number(search.get('page') ?? '1');
  if (!Number.isInteger(page) || page < 1 || page > 100000) throw new HttpError(422, '页码不正确。');
  return { page, limit: 30, offset: (page - 1) * 30 };
}

export function rateLimiter() {
  const buckets = new Map();
  let nextCleanup = 0;
  return (key, maximum, interval) => {
    const now = Date.now();
    if (now >= nextCleanup) {
      for (const [id, bucket] of buckets) if (bucket.until < now) buckets.delete(id);
      nextCleanup = now + 60_000;
    }
    const previous = buckets.get(key);
    const bucket = previous?.until > now ? previous : { count: 0, until: now + interval };
    if (bucket.count >= maximum) throw new HttpError(429, '操作过于频繁，请稍后重试。');
    bucket.count++;
    buckets.set(key, bucket);
  };
}
