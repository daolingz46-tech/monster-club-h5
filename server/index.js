import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import { createReadStream, existsSync, mkdirSync, readFileSync, realpathSync, renameSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { extname, join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createApi } from './api.js';
import { matchingSiteTag, publishedSite, publishedTag, siteTag } from './db.js';
import { openDatabase } from './sqlite.js';
import { bytes, HttpError, securityHeaders, sendJson, storefrontHtml } from './http.js';
import { maxImageBytes, mediaName, uploadPath } from './media.js';
import { createSiteEvents } from './site-events.js';

const project = fileURLToPath(new URL('../', import.meta.url));
const loopbacks = new Set(['127.0.0.1', 'localhost', '::1', '[::1]']);
const contentTypes = {
  '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.html': 'text/html; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.webp': 'image/webp', '.gif': 'image/gif', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.woff2': 'font/woff2',
};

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
  const clientIpHeader = settings.trustLoopbackProxy ? 'x-real-ip' : undefined;
  return { ...settings, origin: url?.origin, secure: Boolean(secure), localSetup, clientIpHeader };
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

async function saveUpload(request, directory) {
  const data = await bytes(request, maxImageBytes);
  const name = mediaName(data);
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
    const html = storefrontHtml(readFileSync(join(staticRoot, 'index.html'), 'utf8'));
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
  const events = createSiteEvents();
  const api = createApi({ db, settings, onPublish: events.publish, uploadMedia: request => saveUpload(request, mediaFolder) });

  const server = createServer({ requestTimeout: 30_000, headersTimeout: 12_000 }, async (request, response) => {
    for (const [name, value] of Object.entries(securityHeaders())) response.setHeader(name, value);
    try {
      const origin = verifiedOrigin(request, settings, server.address().port);
      if (!request.url?.startsWith('/') || request.url.startsWith('//')) throw new HttpError(400, '地址无效。');
      const url = new URL(request.url, origin);
      if (url.origin !== origin) throw new HttpError(400, '地址无效。');
      if (!url.pathname.startsWith('/api/')) return serveStatic(request, response, url, staticRoot, mediaFolder);
      if (!['GET', 'HEAD'].includes(request.method) && request.headers.origin !== origin) throw new HttpError(403, '请求来源与本站不一致。');
      if (request.method === 'GET' && url.pathname === '/api/site-events') {
        events.subscribe(response, publishedTag(db));
        return;
      }
      if (request.method === 'GET' && url.pathname === '/api/site-config') {
        const tag = publishedTag(db);
        const headers = { 'Cache-Control': 'no-store, no-transform', ETag: tag, 'Content-Type': contentTypes['.json'] };
        if (matchingSiteTag(request.headers['if-none-match'], tag)) {
          response.writeHead(304, headers).end();
          return;
        }
        const site = publishedSite(db);
        response.writeHead(200, { ...headers, ETag: siteTag(site.release_version, site.published_at) }).end(site.published);
        return;
      }
      const result = await api(request, response, url);
      if (result instanceof Response) {
        const body = result.body ? Buffer.from(await result.arrayBuffer()) : undefined;
        response.writeHead(result.status, Object.fromEntries(result.headers));
        response.end(body);
      } else sendJson(response, result);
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
  return { server, settings, closeStreams: events.close };
}


if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const { server, settings, closeStreams } = createStorefront(readSettings());
  const stop = () => {
    server.close();
    closeStreams();
  };
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
  server.listen(settings.port, settings.host, () => {
    const site = settings.origin ?? `http://${settings.host === '::1' ? '[::1]' : settings.host}:${server.address().port}`;
    console.log(`店铺 ${site}/`);
    console.log(`后台 ${site}/#/admin`);
  });
}
