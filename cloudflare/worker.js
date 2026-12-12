import { DurableObject } from 'cloudflare:workers';
import { Readable } from 'node:stream';
import defaults from '../src/content/site.json';
import { createApi } from '../server/api.js';
import { initializeDatabase, matchingSiteTag, publishedSite, publishedTag, siteTag } from '../server/db.js';
import { HttpError, securityHeaders } from '../server/http.js';
import { entrySnapshot, storefrontStream } from './startup.js';
import { uploadPath } from '../server/media.js';
import { durableMedia } from './media.js';
import { durableRateLimiter, sqliteAdapter } from './storage.js';

const localHosts = new Set(['127.0.0.1', 'localhost', '[::1]']);
const noCache = { 'Cache-Control': 'no-store' };

function nodeRequest(request) {
  const body = request.body ? Readable.fromWeb(request.body) : Readable.from([]);
  return Object.assign(body, {
    method: request.method,
    headers: Object.fromEntries(request.headers),
    socket: { remoteAddress: request.headers.get('CF-Connecting-IP') ?? '127.0.0.1' },
  });
}

function cookies(headers) {
  return {
    getHeader: name => name.toLowerCase() === 'set-cookie' ? headers.getSetCookie() : headers.get(name),
    setHeader(name, value) {
      headers.delete(name);
      for (const item of Array.isArray(value) ? value : [value]) headers.append(name, item);
    },
  };
}

export class ClubStore extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.db = sqliteAdapter(ctx.storage);
    initializeDatabase(this.db, () => defaults);
    this.media = durableMedia(this.db);
    this.api = createApi({
      db: this.db,
      settings: {
        secure: true,
        localSetup: false,
        setupToken: env.CLUB_SETUP_TOKEN,
        smsUrl: env.CLUB_SMS_WEBHOOK_URL,
        smsToken: env.CLUB_SMS_WEBHOOK_TOKEN,
        otpSecret: env.CLUB_OTP_SECRET,
      },
      limit: durableRateLimiter(this.db),
      uploadMedia: this.media.upload,
      onPublish: tag => {
        this.startup = undefined;
        for (const socket of ctx.getWebSockets()) {
          if (socket.readyState !== WebSocket.OPEN) continue;
          try { socket.send(tag); } catch { socket.close(); }
        }
      },
    });
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }

  getStartup() {
    if (!this.startup) {
      const { published, release_version, published_at } = publishedSite(this.db);
      this.startup = entrySnapshot(JSON.parse(published), siteTag(release_version, published_at));
    }
    return this.startup;
  }

  async fetch(request) {
    const url = new URL(request.url);
    try {
      const upload = url.pathname.match(uploadPath);
      if (upload) return this.media.serve(request, upload[1]);
      const isRead = request.method === 'GET' || request.method === 'HEAD';
      const sameOrigin = request.headers.get('Origin') === url.origin;
      if (!isRead && !sameOrigin) throw new HttpError(403, '请求来源与本站不一致。');

      if (request.method === 'GET' && url.pathname === '/api/site-config') {
        const tag = publishedTag(this.db);
        const headers = { ...noCache, ETag: tag, 'Content-Type': 'application/json; charset=utf-8' };
        if (matchingSiteTag(request.headers.get('If-None-Match'), tag)) return new Response(null, { status: 304, headers });
        // Only an exact release URL can be reused without revalidation.
        if (url.search === '?release=' + tag.slice(1, -1)) {
          headers['Cache-Control'] = 'public, max-age=86400, immutable';
        }
        return new Response(publishedSite(this.db).published, { headers });
      }

      if (request.method === 'GET' && url.pathname === '/api/site-events') {
        if (!sameOrigin) throw new HttpError(403, '请求来源与本站不一致。');
        if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') throw new HttpError(426, '请通过店铺页面连接更新。');
        const [client, server] = Object.values(new WebSocketPair());
        this.ctx.acceptWebSocket(server);
        server.send(publishedTag(this.db));
        return new Response(null, { status: 101, webSocket: client });
      }

      const headers = new Headers({ ...noCache, 'X-Content-Type-Options': 'nosniff' });
      const result = await this.api(nodeRequest(request), cookies(headers), url);
      return result instanceof Response ? result : Response.json(result, { headers });
    } catch (error) {
      if (error instanceof HttpError) return Response.json({ error: error.message, code: error.code }, { status: error.status, headers: noCache });
      console.error('请求处理失败', error.code || error.name, url.pathname);
      return Response.json({ error: '服务暂时无法处理请求。' }, { status: 500, headers: noCache });
    }
  }
}

async function publicAsset(request, store, ctx) {
  const cache = caches.default;
  const key = new Request(request.url);
  const hit = await cache.match(key).catch(() => undefined);
  if (hit) return hit;
  const response = await store.fetch(key);
  if (response.status === 200 && response.headers.get('Cache-Control')?.includes('immutable')) {
    ctx.waitUntil(cache.put(key, response.clone()).catch(() => {}));
  }
  return response;
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const local = localHosts.has(url.hostname);
    if (!local && url.hostname !== env.CLUB_PUBLIC_HOST) return new Response('店铺地址不存在。', { status: 404 });
    if (!local && url.protocol !== 'https:') {
      url.protocol = 'https:';
      return Response.redirect(url, 308);
    }
    if (url.pathname.startsWith('/api/') || uploadPath.test(url.pathname)) {
      const store = env.CLUB_STORE.getByName('storefront');
      const release = url.pathname === '/api/site-config' && /^\?release=site-\d+-\d+$/.test(url.search);
      const image = uploadPath.test(url.pathname) && !url.search;
      if ((release || image) && request.method === 'GET' && !request.headers.has('If-None-Match') && !request.headers.has('Range')) {
        return publicAsset(request, store, ctx);
      }
      return store.fetch(request);
    }
    if (url.pathname === '/' || url.pathname === '/index.html') {
      if (request.method !== 'GET' && request.method !== 'HEAD') return new Response(null, { status: 405 });
      const startup = request.method === 'GET'
        ? env.CLUB_STORE.getByName('storefront').getStartup().catch(() => null)
        : null;
      const index = await env.ASSETS.fetch(new Request(new URL('/index.html', url), { method: request.method }));
      if (!index.ok) return index;
      const liveOrigin = `${url.protocol === 'https:' ? 'wss:' : 'ws:'}//${url.host}`;
      const headers = { ...securityHeaders(liveOrigin), 'Cache-Control': 'no-store, no-transform', 'Content-Type': 'text/html; charset=utf-8' };
      const html = request.method === 'HEAD' ? null : storefrontStream(await index.text(), startup);
      return new Response(html, { headers });
    }
    return env.ASSETS.fetch(request);
  },
};
