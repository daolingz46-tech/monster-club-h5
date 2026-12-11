import { createAuth } from './auth.js';
import { adminSite, publishDraft, replaceDraft, siteTag } from './db.js';
import { addOrderMessage, adminOrders, cancelOrder, createFeedback, createOrder, customerOrders, listFeedback, orderDetails, orderMessages, updateFeedback, updateOrder } from './commerce.js';
import { clientAddress, HttpError, pageFrom, rateLimiter, requestJson } from './http.js';

const uuidPath = '([a-f0-9-]{36})';
const adminOrderPath = new RegExp(`^/api/admin/orders/${uuidPath}(/messages)?$`);
const customerOrderPath = new RegExp(`^/api/orders/${uuidPath}(/messages|/cancel)?$`);
const feedbackPath = new RegExp(`^/api/admin/feedback/${uuidPath}$`);
const emptyPage = page => ({ items: [], page, more: false });

export function createApi({ db, settings, uploadMedia, onPublish, limit = rateLimiter() }) {
  const auth = createAuth(db, settings, limit);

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
      case 'POST /api/admin/site/publish': {
        const published = publishDraft(db, (await requestJson(request)).version);
        onPublish(siteTag(published.publishedRevision, published.publishedAt));
        return published;
      }
      case 'POST /api/admin/media': return uploadMedia(request);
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
        limit(`guest:${clientAddress(request, settings.clientIpHeader)}`, 35, 60_000);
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

  return api;
}

function beforeMessage(url) {
  const value = Number(url.searchParams.get('before') ?? '0');
  if (!Number.isSafeInteger(value) || value < 0) throw new HttpError(422, '消息页码不正确。');
  return value;
}
