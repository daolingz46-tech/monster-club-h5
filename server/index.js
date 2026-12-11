import { createServer } from 'node:http';
import { createHash, randomUUID } from 'node:crypto';
import { createReadStream, existsSync, mkdirSync, readFileSync, realpathSync, renameSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { extname, join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createAuth } from './auth.js';
import { adminSite, openDatabase, publishDraft, publishedSite, replaceDraft } from './db.js';
import { addOrderMessage, adminOrders, cancelOrder, createFeedback, createOrder, customerOrders, listFeedback, orderDetails, orderMessages, updateFeedback, updateOrder } from './commerce.js';
import { bytes, clientAddress, HttpError, pageFrom, rateLimiter, requestJson, sendJson } from './http.js';

const project = fileURLToPath(new URL('../', import.meta.url));
const loopbacks = new Set(['127.0.0.1', 'localhost', '::1', '[::1]']);
const uuidPath = '([a-f0-9-]{36})';
const adminOrderPath = new RegExp(`^/api/admin/orders/${uuidPath}(/messages)?$`);
const customerOrderPath = new RegExp(`^/api/orders/${uuidPath}(/messages|/cancel)?$`);
const feedbackPath = new RegExp(`^/api/admin/feedback/${uuidPath}$`);
const uploadPath = /^\/media\/uploads\/([a-f0-9]{64}\.(?:jpg|png|webp|gif))$/;
const contentTypes = {
  '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.html': 'text/html; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.webp': 'image/webp', '.gif': 'image/gif', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.woff2': 'font/woff2',
};
const emptyPage = page => ({ items: [], page, more: false });

export function readSettings(env = process.env) {
  return {
    host: env.CLUB_HOST || '127.0.0.1',
    port: Number(env.CLUB_PORT || 4180),
    origin: env.CLUB_ORIGIN || '',
    dataDir: resolve(env.CLUB_DATA_DIR || join(project, '.club-data')),
    distDir: join(project, 'dist'),
    setupToken: env.CLUB_SETUP_TOKEN || '',
    smsUrl: env.CLUB_SMS_WEBHOOK_URL || '',
    smsToken: env.CLUB_SMS_WEBHOOK_TOKEN || '',
    otpSecret: env.CLUB_OTP_SECRET || '',
    devSms: env.CLUB_DEV_SMS === '1',
    trustLoopbackProxy: env.CLUB_TRUST_LOOPBACK_PROXY === '1',
  };
}

function normalizeSettings(options) {
  const settings = { ...readSettings({}), ...options };
  if (!Number.isInteger(settings.port) || settings.port < 0 || settings.port > 65535) throw new Error('CLUB_PORT 无效。');
  const url = settings.origin ? new URL(settings.origin) : null;
  if (url && (settings.origin.replace(/\/$/, '') !== url.origin || !['http:', 'https:'].includes(url.protocol))) throw new Error('CLUB_ORIGIN 请填写站点的完整来源，含协议和域名。');
  const secure = url?.protocol === 'https:';
  const localSetup = loopbacks.has(settings.host) && (!url || loopbacks.has(url.hostname) && !secure);
  if (!localSetup && !secure) throw new Error('外部访问请先配置 HTTPS 站点来源 CLUB_ORIGIN。');
  if (settings.devSms && !localSetup) throw new Error('本地验证码模式限本机访问。');
  if (settings.smsUrl) {
    const gateway = new URL(settings.smsUrl);
    if (gateway.protocol !== 'https:' || gateway.username || gateway.password) throw new Error('短信网关须使用 HTTPS。');
  }
  if (!localSetup && settings.setupToken && settings.setupToken.length < 24) throw new Error('对外使用的初始化令牌至少需要 24 个字符。');
  return { ...settings, origin: url?.origin, secure: Boolean(secure), localSetup };
}

function verifiedOrigin(request, settings, port) {
  const requestedHost = request.headers.host;
  if (settings.origin) {
    if (requestedHost !== new URL(settings.origin).host) throw new HttpError(403, '访问地址与服务配置不一致。');
    return settings.origin;
  }
  const allowed = [`127.0.0.1:${port}`, `localhost:${port}`, `[::1]:${port}`];
  if (!allowed.includes(requestedHost)) throw new HttpError(403, '访问地址与服务配置不一致。');
  return `http://${requestedHost}`;
}

function uploadExtension(data) {
  if (data.subarray(0, 8).toString('hex') === '89504e470d0a1a0a') return 'png';
  if (data.subarray(0, 3).toString('hex') === 'ffd8ff') return 'jpg';
  if (data.subarray(0, 4).toString() === 'RIFF' && data.subarray(8, 12).toString() === 'WEBP') return 'webp';
  if (/^GIF8[79]a$/.test(data.subarray(0, 6).toString())) return 'gif';
  throw new HttpError(415, '请选择 PNG、JPEG、WebP 或 GIF 图片。');
}

async function saveUpload(request, directory) {
  const data = await bytes(request, 12 * 1024 * 1024);
  const name = `${createHash('sha256').update(data).digest('hex')}.${uploadExtension(data)}`;
  const target = join(directory, name);
  if (!existsSync(target)) {
    const temporary = join(directory, `${randomUUID()}.part`);
    try {
      writeFileSync(temporary, data, { flag: 'wx', mode: 0o600 });
      renameSync(temporary, target);
    } finally {
      if (existsSync(temporary)) unlinkSync(temporary);
    }
  }
  return { url: `/media/uploads/${name}` };
}

function secureHeaders(response) {
  response.setHeader('X-Content-Type-Options', 'nosniff');
  response.setHeader('Referrer-Policy', 'no-referrer');
  response.setHeader('Content-Security-Policy', "default-src 'self'; img-src 'self' https: data:; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'");
}

function serveFile(request, response, file, cache) {
  let info;
  try { info = statSync(file); } catch (error) {
    if (error.code !== 'ENOENT' && error.code !== 'ENOTDIR') throw error;
  }
  if (!info?.isFile()) throw new HttpError(404, '文件不存在。');
  response.writeHead(200, { 'Content-Type': contentTypes[extname(file).toLowerCase()] ?? 'application/octet-stream', 'Content-Length': info.size, 'Cache-Control': cache });
  if (request.method === 'HEAD') response.end();
  else {
    const stream = createReadStream(file);
    stream.once('error', () => response.destroy());
    response.once('close', () => stream.destroy());
    stream.pipe(response);
  }
}

function serveStatic(request, response, url, staticRoot, mediaFolder) {
  if (!['GET', 'HEAD'].includes(request.method)) throw new HttpError(405, '此地址只支持读取。');
  if (url.pathname === '/' || url.pathname === '/index.html') {
    const html = readFileSync(join(staticRoot, 'index.html'), 'utf8').replace('</head>', '    <meta name="club-backend" content="enabled" />\n  </head>');
    response.writeHead(200, { 'Content-Type': contentTypes['.html'], 'Cache-Control': 'no-cache' });
    response.end(request.method === 'HEAD' ? undefined : html);
    return;
  }
  const upload = url.pathname.match(uploadPath);
  if (upload) return serveFile(request, response, join(mediaFolder, upload[1]), 'public, max-age=31536000, immutable');
  let pathname;
  try { pathname = decodeURIComponent(url.pathname); } catch { throw new HttpError(400, '文件地址无效。'); }
  if (pathname.includes('\\') || pathname.includes('\0')) throw new HttpError(400, '文件地址无效。');
  const file = resolve(staticRoot, `.${pathname}`);
  const path = relative(staticRoot, file);
  if (!path || path.startsWith('..') || resolve(staticRoot, path) !== file || !existsSync(file)) throw new HttpError(404, '文件不存在。');
  const real = realpathSync(file);
  if (relative(staticRoot, real).startsWith('..')) throw new HttpError(404, '文件不存在。');
  return serveFile(request, response, real, pathname.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'public, max-age=3600');
}

export function createStorefront(options = {}) {
  const settings = normalizeSettings(options);
  if (!existsSync(join(settings.distDir, 'index.html'))) throw new Error('请先运行 npm run build，再启动后台。');
  const staticRoot = realpathSync(settings.distDir);
  const db = openDatabase(settings.dataDir);
  const mediaFolder = join(settings.dataDir, 'uploads');
  mkdirSync(mediaFolder, { recursive: true, mode: 0o700 });
  const auth = createAuth(db, settings);
  const limit = rateLimiter();

  async function admin(request, response, url, key) {
    switch (key) {
      case 'GET /api/admin/session': return auth.adminStatus(request);
      case 'POST /api/admin/setup': return auth.setup(request, response, await requestJson(request));
      case 'POST /api/admin/login': return auth.adminLogin(request, response, await requestJson(request));
      case 'POST /api/admin/logout': auth.logout(request, response, 'admin'); return { ok: true };
    }
    if (!auth.actor(request, 'admin')) throw new HttpError(401, '请先登录后台。', 'admin_required');
    switch (key) {
      case 'GET /api/admin/site': return adminSite(db);
      case 'PUT /api/admin/site': return replaceDraft(db, await requestJson(request, 4 * 1024 * 1024));
      case 'POST /api/admin/site/publish': return publishDraft(db, (await requestJson(request)).version);
      case 'POST /api/admin/media': return saveUpload(request, mediaFolder);
      case 'GET /api/admin/orders': return adminOrders(db, pageFrom(url.searchParams), url.searchParams.get('status') ?? '');
      case 'GET /api/admin/feedback': return listFeedback(db, pageFrom(url.searchParams), '', url.searchParams.get('status') ?? '');
      case 'POST /api/admin/password': return auth.changePassword(request, response, await requestJson(request));
    }
    const order = url.pathname.match(adminOrderPath);
    if (order) {
      if (order[2] && request.method === 'GET') return orderMessages(db, order[1], undefined, beforeMessage(url));
      if (order[2] && request.method === 'POST') return addOrderMessage(db, order[1], undefined, (await requestJson(request)).body);
      if (!order[2] && request.method === 'PATCH') return updateOrder(db, order[1], await requestJson(request));
    }
    const feedback = url.pathname.match(feedbackPath);
    if (feedback && request.method === 'PATCH') return updateFeedback(db, feedback[1], await requestJson(request));
    throw new HttpError(404, '后台接口不存在。');
  }

  async function api(request, response, url) {
    const key = `${request.method} ${url.pathname}`;
    if (url.pathname.startsWith('/api/admin/')) return admin(request, response, url, key);
    switch (key) {
      case 'GET /api/health': return { ok: true };
      case 'GET /api/session': return auth.status(request);
      case 'POST /api/session/guest':
        if (auth.customer(request)) return { ok: true };
        limit(`guest:${clientAddress(request, settings.trustLoopbackProxy)}`, 35, 60_000);
        auth.customer(request, response, true);
        return { ok: true };
      case 'POST /api/auth/otp': return auth.sendOtp(request, await requestJson(request));
      case 'POST /api/auth/login': return auth.loginCustomer(request, response, await requestJson(request));
      case 'POST /api/auth/logout': auth.logout(request, response, 'customer'); return { ok: true };
      case 'GET /api/orders': return customerOrders(db, auth.customer(request)?.id, pageFrom(url.searchParams), url.searchParams.get('status') ?? '');
      case 'GET /api/feedback': {
        const paging = pageFrom(url.searchParams);
        const person = auth.customer(request);
        return person ? listFeedback(db, paging, person.id) : emptyPage(paging.page);
      }
    }
    const order = url.pathname.match(customerOrderPath);
    if (order || key === 'POST /api/orders' || key === 'POST /api/feedback') {
      const person = auth.customer(request);
      if (!person) throw new HttpError(401, '请重新打开页面后再试。', 'customer_required');
      if (request.method !== 'GET') limit(`customer:write:${person.id}`, 30, 60_000);
      if (key === 'POST /api/orders') return createOrder(db, person, await requestJson(request));
      if (key === 'POST /api/feedback') return createFeedback(db, person.id, await requestJson(request));
      if (!order[2] && request.method === 'GET') return orderDetails(db, order[1], person.id);
      if (order[2] === '/cancel' && request.method === 'POST') return cancelOrder(db, order[1], person.id);
      if (order[2] === '/messages' && request.method === 'GET') return orderMessages(db, order[1], person.id, beforeMessage(url));
      if (order[2] === '/messages' && request.method === 'POST') return addOrderMessage(db, order[1], person.id, (await requestJson(request)).body);
    }
    throw new HttpError(404, '接口不存在。');
  }

  const server = createServer({ requestTimeout: 30_000, headersTimeout: 12_000 }, async (request, response) => {
    secureHeaders(response);
    try {
      const origin = verifiedOrigin(request, settings, server.address().port);
      if (!request.url?.startsWith('/') || request.url.startsWith('//')) throw new HttpError(400, '地址无效。');
      const url = new URL(request.url, origin);
      if (url.origin !== origin) throw new HttpError(400, '地址无效。');
      if (!url.pathname.startsWith('/api/')) return serveStatic(request, response, url, staticRoot, mediaFolder);
      if (!['GET', 'HEAD'].includes(request.method) && request.headers.origin !== origin) throw new HttpError(403, '请求来源与本站不一致。');
      if (request.method === 'GET' && url.pathname === '/api/site-config') {
        const site = publishedSite(db);
        const tag = `"site-${site.release_version}-${Date.parse(site.published_at)}"`;
        const headers = { 'Cache-Control': 'no-cache', ETag: tag, 'Content-Type': contentTypes['.json'] };
        if (request.headers['if-none-match'] === tag) response.writeHead(304, headers).end();
        else response.writeHead(200, headers).end(site.published);
        return;
      }
      sendJson(response, await api(request, response, url));
    } catch (error) {
      if (response.headersSent) { response.destroy(); return; }
      if (error instanceof HttpError) sendJson(response, { error: error.message, code: error.code }, error.status);
      else {
        console.error('请求处理失败', error.code || error.name);
        sendJson(response, { error: '服务暂时无法处理请求。' }, 500);
      }
    }
  });
  server.once('close', () => db.close());
  return { server, settings };
}

function beforeMessage(url) {
  const value = Number(url.searchParams.get('before') ?? '0');
  if (!Number.isSafeInteger(value) || value < 0) throw new HttpError(422, '消息页码不正确。');
  return value;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const { server, settings } = createStorefront(readSettings());
  server.listen(settings.port, settings.host, () => {
    const site = settings.origin ?? `http://${settings.host === '::1' ? '[::1]' : settings.host}:${server.address().port}`;
    console.log(`店铺 ${site}/`);
    console.log(`后台 ${site}/#/admin`);
  });
}
