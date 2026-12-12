import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { once } from 'node:events';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { createStorefront } from './index.js';
import { openDatabase } from './sqlite.js';
import { entrySnapshot, storefrontStream } from '../cloudflare/startup.js';

test('storefront streams assets before the release and limits inline content to the entry form', async () => {
  const site = JSON.parse(readFileSync(new URL('../src/content/site.json', import.meta.url)));
  site.entry.enabled = true;
  site.club.name = '</script><div>测试 & "店铺"</div>';
  site.entry.privacy.body = 'policy body';
  site.checkout.paymentInstructions = 'payment details';
  const snapshot = entrySnapshot(site, '"site-3-123"');
  const template = '<html><head><script src="/app.js"></script></head><body></body></html>';
  const startup = Promise.withResolvers();
  const reader = storefrontStream(template, startup.promise).getReader();
  const head = new TextDecoder().decode((await reader.read()).value);
  assert.match(head, /app\.js/);
  startup.resolve(snapshot);
  const html = head + new TextDecoder().decode((await reader.read()).value);
  assert.match(html, /href="\/api\/site-config\?release=site-3-123"/);
  assert.doesNotMatch(html, /<div>测试|policy body|payment details|"services":/);
  const embedded = JSON.parse(html.match(/id="club-startup">(.+?)<\/script>/)[1]);
  assert.equal(embedded.preview.club.name, site.club.name);
  site.entry.enabled = false;
  assert.equal(entrySnapshot(site, '"site-4-124"').preview, null);
  const fallback = await new Response(storefrontStream(template, Promise.resolve(null))).text();
  assert.match(fallback, /href="\/api\/site-config"/);
  assert.doesNotMatch(fallback, /club-startup/);
});

async function fixture(t) {
  const root = realpathSync(tmpdir());
  const temporary = mkdtempSync(join(root, 'club-test-'));
  const distDir = join(temporary, 'dist');
  const dataDir = join(temporary, 'data');
  mkdirSync(distDir);
  writeFileSync(join(distDir, 'index.html'), '<html><head></head><body>Test storefront</body></html>');
  let server;

  async function start() {
    ({ server } = createStorefront({ distDir, dataDir, devSms: true }));
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    return `http://127.0.0.1:${server.address().port}`;
  }

  async function stop() {
    if (server?.listening) await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  }
  t.after(async () => {
    await stop();
    if (dirname(temporary) === root) rmSync(temporary, { recursive: true, force: true });
  });

  let origin = await start();
  function browser() {
    const cookies = new Map();
    return async (path, { method = 'GET', body, headers = {} } = {}) => {
      const cookie = [...cookies].map(([key, value]) => `${key}=${value}`).join('; ');
      const response = await fetch(origin + path, {
        method,
        headers: {
          ...(cookie ? { Cookie: cookie } : {}),
          ...(method !== 'GET' ? { Origin: origin } : {}),
          ...(body && !Buffer.isBuffer(body) ? { 'Content-Type': 'application/json' } : {}),
          ...headers,
        },
        body: body && !Buffer.isBuffer(body) ? JSON.stringify(body) : body,
      });
      for (const header of response.headers.getSetCookie()) {
        const [key, value] = header.split(';')[0].split('=');
        if (value) cookies.set(key, value);
        else cookies.delete(key);
      }
      const type = response.headers.get('content-type') ?? '';
      const data = response.status === 304 ? undefined : type.includes('application/json') ? await response.json() : Buffer.from(await response.arrayBuffer());
      return { status: response.status, data, headers: response.headers };
    };
  }

  const post = (browser, path, body) => browser(path, { method: 'POST', body });
  async function manager() {
    const client = browser();
    const password = randomBytes(18).toString('hex');
    const setup = await post(client, '/api/admin/setup', { username: 'operator', password });
    assert.equal(setup.status, 200);
    assert.equal(setup.data.admin.username, 'operator');
    return { client, password };
  }

  return { browser, manager, post, origin, dataDir, restart: async () => { await stop(); origin = await start(); } };
}

test('administrator saves a private draft, publishes it, and retains it after restart', async t => {
  const { browser, manager, post, restart } = await fixture(t);
  const publicUser = browser();
  assert.equal((await publicUser('/api/admin/site')).status, 401);
  assert.equal((await publicUser('/api/admin/setup', { method: 'POST', body: {}, headers: { Origin: 'https://unrelated.example' } })).status, 403);
  const html = (await publicUser('/')).data.toString();
  assert.match(html, /club-backend/);
  assert.match(html, /rel="preload" href="\/api\/site-config" as="fetch" crossorigin/);
  const { client, password } = await manager();
  assert.equal((await post(publicUser, '/api/admin/setup', { username: 'second', password })).status, 409);

  const previous = await publicUser('/api/site-config');
  const { draft, version } = (await client('/api/admin/site')).data;
  const original = draft.club.name;
  draft.club.name = '后台发布测试俱乐部';
  draft.club.privateMeta = 'must stay outside the public content schema';
  draft.club.recruitment.url = 'https://recruit.example/';
  draft.home.sections.find(section => section.id === 'banner').visible = false;
  draft.posts.push({ id: 'official-test', title: '公告', summary: '', body: '测试官方消息', date: '2026-01-01', official: true });
  const uploaded = await client('/api/admin/media', { method: 'POST', body: readFileSync(new URL('../public/media/club-original-logo.png', import.meta.url)) });
  assert.equal(uploaded.status, 200);
  assert.match(uploaded.data.url, /^\/media\/uploads\/[a-f0-9]{64}\.png$/);
  draft.club.logo = uploaded.data.url;
  draft.navigation[0].activeImage = uploaded.data.url;
  draft.checkout.paymentInstructions = '转账时请填写订单号。';
  draft.checkout.paymentQr = uploaded.data.url;
  draft.services[0].gallery = [uploaded.data.url, '', '/media/club-original-logo.png'];
  draft.entry.checks = [{ title: '我已确认服务说明', desc: '测试确认项', privateMeta: 'discard' }];
  assert.equal((await client('/api/admin/media', { method: 'POST', body: Buffer.from('<svg></svg>') })).status, 415);

  const saved = await client('/api/admin/site', { method: 'PUT', body: { draft, version } });
  assert.equal(saved.data.draftUnpublished, true);
  assert.equal(saved.data.draft.club.privateMeta, undefined);
  assert.equal((await publicUser('/api/site-config')).data.club.name, original);
  assert.equal((await client('/api/admin/site', { method: 'PUT', body: { draft, version } })).status, 409);
  const published = await post(client, '/api/admin/site/publish', { version: saved.data.version });
  assert.equal(published.data.publishedRevision, 2);
  const next = await publicUser('/api/site-config', { headers: { 'If-None-Match': previous.headers.get('etag') } });
  assert.equal(next.data.club.name, draft.club.name);
  assert.equal(next.data.club.logo, uploaded.data.url);
  assert.equal(next.data.club.recruitment.url, 'https://recruit.example/');
  assert.equal(next.data.navigation[0].activeImage, uploaded.data.url);
  assert.equal(next.data.checkout.paymentInstructions, '转账时请填写订单号。');
  assert.equal(next.data.checkout.paymentQr, uploaded.data.url);
  assert.deepEqual(next.data.services[0].gallery, [uploaded.data.url, '/media/club-original-logo.png']);
  assert.deepEqual(next.data.entry.checks, [{ title: '我已确认服务说明', desc: '测试确认项' }]);
  assert.equal(next.data.posts.find(post => post.id === 'official-test').official, true);
  assert.equal(next.data.home.sections.find(section => section.id === 'banner').visible, false);
  assert.equal((await publicUser('/api/site-config', { headers: { 'If-None-Match': next.headers.get('etag') } })).status, 304);
  await restart();
  assert.equal((await publicUser('/api/site-config')).data.club.name, draft.club.name);
  assert.equal((await publicUser(uploaded.data.url)).headers.get('content-type'), 'image/png');
  assert.equal((await client('/api/admin/site')).status, 200);
});

test('an open event stream receives the published release without receiving the draft', async t => {
  const { origin, browser, manager, post } = await fixture(t);
  const { client } = await manager();
  const visitor = browser();
  const previous = await visitor('/api/site-config');
  const oldTag = previous.headers.get('etag');
  const response = await fetch(`${origin}/api/site-events`, { signal: AbortSignal.timeout(5000) });
  assert.match(response.headers.get('content-type'), /^text\/event-stream/);
  assert.match(response.headers.get('cache-control'), /no-store/);
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = '';
  async function readFrame() {
    while (!buffer.includes('\n\n')) {
      const { done, value } = await reader.read();
      assert.equal(done, false);
      buffer += value;
    }
    const boundary = buffer.indexOf('\n\n');
    const frame = buffer.slice(0, boundary);
    buffer = buffer.slice(boundary + 2);
    return frame;
  }

  try {
    assert.equal(await readFrame(), `event: release\ndata: ${oldTag}`);
    const { draft, version } = (await client('/api/admin/site')).data;
    draft.club.name = '实时发布测试';
    const saved = await client('/api/admin/site', { method: 'PUT', body: { draft, version } });
    assert.equal(saved.status, 200);
    assert.equal((await visitor('/api/site-config', { headers: { 'If-None-Match': oldTag } })).status, 304);
    assert.equal((await post(client, '/api/admin/site/publish', { version: saved.data.version })).status, 200);
    const latest = await visitor('/api/site-config', { headers: { 'If-None-Match': oldTag } });
    assert.equal(latest.data.club.name, draft.club.name);
    assert.equal(await readFrame(), `event: release\ndata: ${latest.headers.get('etag')}`);
    assert.match(latest.headers.get('cache-control'), /no-store/);
    assert.equal((await visitor('/api/site-config', { headers: { 'If-None-Match': `W/${latest.headers.get('etag')}` } })).status, 304);
  } finally {
    await reader.cancel();
  }
});

test('paid orders follow the proof workflow, restrict evidence and preserve the order after restart', async t => {
  const { browser, manager, post, restart } = await fixture(t);
  const buyer = browser();
  const outsider = browser();
  const { client } = await manager();
  await post(buyer, '/api/session/guest');
  await post(outsider, '/api/session/guest');
  const config = (await buyer('/api/site-config')).data;
  const service = config.services.find(product => product.id === 'goods-266');
  const plan = service.plans[1];
  const input = { requestId: randomUUID(), serviceId: service.id, planId: plan.id, quantity: 2, gameId: '123456', platform: service.platforms[0], note: '测试订单', addonIds: [], expectedTotal: plan.priceCents * 2 };
  assert.equal((await post(buyer, '/api/orders', { ...input, expectedTotal: 1 })).data.code, 'price_changed');
  const [first, duplicate] = await Promise.all([post(buyer, '/api/orders', input), post(buyer, '/api/orders', input)]);
  assert.equal(first.data.id, duplicate.data.id);
  assert.equal(first.data.totalCents, plan.priceCents * 2);
  assert.equal(first.data.status, 'unpaid');
  assert.equal(first.data.paymentStatus, 'unpaid');
  assert.equal(first.data.canCancel, true);
  const id = first.data.id;
  const path = `/api/orders/${id}`;
  const adminPath = `/api/admin/orders/${id}`;
  const action = (version, value, assigneeId) => client(adminPath, { method: 'PATCH', body: { version, action: value, assigneeId } });
  const image = readFileSync(new URL('../public/media/club-original-logo.png', import.meta.url));
  assert.equal((await buyer('/api/orders')).data.items.length, 1);
  assert.deepEqual((await buyer('/api/orders?status=unpaid')).data.items.map(order => order.id), [id]);
  assert.equal((await outsider(`/api/orders/${id}`)).status, 404);
  assert.equal((await post(outsider, `/api/orders/${id}/messages`, { body: '另一位访客' })).status, 404);
  assert.equal((await post(outsider, '/api/feedback', { orderId: id, body: '无法关联此订单' })).status, 404);

  const adminOrders = await client('/api/admin/orders');
  assert.equal(adminOrders.data.items[0].id, id);
  assert.deepEqual(adminOrders.data.items[0].availableActions, ['confirm-payment', 'cancel']);
  assert.equal((await action(1, 'complete')).status, 422);
  assert.equal((await action(1, 'confirm-acceptance')).status, 422);
  assert.equal((await outsider(`${path}/payment-proof?version=1`, { method: 'POST', body: image })).status, 404);
  assert.equal((await buyer(`${path}/payment-proof?version=1`, { method: 'POST', body: Buffer.from('<svg></svg>') })).status, 415);
  const submitted = await post(buyer, `${path}/payment-proof?version=1`, image);
  assert.equal(submitted.status, 200);
  assert.equal(submitted.data.paymentStatus, 'submitted');
  assert.equal(submitted.data.canCancel, false);
  assert.equal(submitted.data.canUploadPaymentProof, true);
  assert.equal((await outsider(submitted.data.paymentProof.url)).status, 404);
  const buyerProof = await buyer(submitted.data.paymentProof.url);
  assert.equal(buyerProof.status, 200);
  assert.equal(buyerProof.headers.get('cache-control'), 'private, no-store');
  assert.deepEqual(buyerProof.data, image);
  assert.equal((await buyer(submitted.data.paymentProof.url, { method: 'HEAD' })).headers.get('content-length'), String(image.length));
  assert.equal((await buyer(`${adminPath}/proofs/payment`)).status, 401);
  const review = await client('/api/admin/orders?status=payment-review');
  assert.deepEqual(review.data.items.map(order => order.id), [id]);
  assert.deepEqual((await client(review.data.items[0].paymentProof.url)).data, image);
  assert.equal((await action(1, 'confirm-payment')).status, 409);
  const paid = await action(submitted.data.version, 'confirm-payment');
  assert.equal(paid.data.status, 'pending');
  assert.equal(paid.data.paymentStatus, 'confirmed');
  assert.ok(paid.data.paidAt);
  assert.equal((await client('/api/admin/orders?status=payment-review')).data.items.length, 0);
  assert.equal((await post(buyer, `${path}/payment-proof?version=${paid.data.version}`, image)).status, 422);
  const accepted = await action(paid.data.version, 'confirm-acceptance', config.members[0].id);
  assert.equal(accepted.data.status, 'serving');
  assert.equal(accepted.data.assignee, config.members[0].name);
  assert.equal(accepted.data.canUploadAcceptanceProof, true);
  assert.deepEqual((await buyer('/api/orders?status=serving')).data.items.map(order => order.id), [id]);
  assert.equal((await buyer('/api/orders?status=pending')).data.items.length, 0);
  assert.equal((await post(buyer, `/api/orders/${id}/cancel`)).status, 409);
  assert.equal((await action(accepted.data.version, 'mark-accepted')).status, 422);
  const screenshot = await post(client, `${adminPath}/acceptance-proof?version=${accepted.data.version}`, image);
  assert.equal(screenshot.status, 200);
  assert.equal((await buyer(path)).data.acceptanceProof, null);
  await post(buyer, '/api/orders', { ...input, requestId: randomUUID() });
  const buyerOrders = (await buyer('/api/orders')).data.items;
  assert.equal(buyerOrders.length, 2);
  assert.ok(buyerOrders.every(order => !Object.hasOwn(order, 'availableActions')));
  assert.equal(buyerOrders.find(order => order.id === id).acceptanceProof, null);
  assert.equal((await buyer(`${path}/proofs/acceptance`)).status, 404);
  const marked = await action(screenshot.data.version, 'mark-accepted');
  assert.equal(marked.data.status, 'serving');
  assert.ok(marked.data.acceptedMarkedAt);
  assert.equal(marked.data.canUploadAcceptanceProof, false);
  assert.equal((await post(client, `${adminPath}/acceptance-proof?version=${marked.data.version}`, image)).status, 422);
  const buyerMarked = await buyer(path);
  assert.deepEqual((await buyer(buyerMarked.data.acceptanceProof.url)).data, image);
  assert.equal((await outsider(buyerMarked.data.acceptanceProof.url)).status, 404);
  const done = await action(marked.data.version, 'complete');
  assert.equal(done.data.status, 'completed');
  await post(buyer, `/api/orders/${id}/messages`, { body: '请确认时间' });
  await post(client, `/api/admin/orders/${id}/messages`, { body: '时间已确认' });
  assert.deepEqual((await buyer(`/api/orders/${id}/messages`)).data.items.slice(-2).map(item => item.body), ['请确认时间', '时间已确认']);

  const feedback = await post(buyer, '/api/feedback', { orderId: id, body: '测试售后' });
  const resolved = await client(`/api/admin/feedback/${feedback.data.id}`, { method: 'PATCH', body: { version: 1, status: 'resolved', reply: '已处理该问题' } });
  assert.equal(resolved.data.status, 'resolved');
  assert.equal((await buyer('/api/feedback')).data.items[0].reply, '已处理该问题');
  assert.equal((await outsider('/api/feedback')).data.items.length, 0);
  await restart();
  assert.equal((await buyer(`/api/orders/${id}`)).data.status, 'completed');
  assert.deepEqual((await buyer(buyerMarked.data.acceptanceProof.url)).data, image);
  assert.equal((await buyer('/api/feedback')).data.items[0].reply, '已处理该问题');
});

test('legacy active orders retain their status and require an explicit payment confirmation', async t => {
  const { browser, manager, post, dataDir, restart } = await fixture(t);
  const buyer = browser();
  const { client } = await manager();
  await post(buyer, '/api/session/guest');
  const config = (await buyer('/api/site-config')).data;
  const service = config.services.find(product => product.id === 'goods-266');
  const plan = service.plans[0];
  const { data: order } = await post(buyer, '/api/orders', { requestId: randomUUID(), serviceId: service.id, planId: plan.id, quantity: 1, gameId: '123456', platform: service.platforms[0], expectedTotal: plan.priceCents });
  const legacyDb = openDatabase(dataDir);
  try {
    legacyDb.prepare('DELETE FROM order_workflow WHERE order_id = ?').run(order.id);
    legacyDb.prepare("UPDATE orders SET status = 'pending' WHERE id = ?").run(order.id);
  } finally {
    legacyDb.close();
  }
  await restart();
  const path = `/api/admin/orders/${order.id}`;
  const { data: legacy } = await client(path);
  assert.equal(legacy.status, 'pending');
  assert.equal(legacy.paymentStatus, 'unknown');
  assert.deepEqual(legacy.availableActions, ['confirm-payment', 'cancel']);
  const receipt = await client(path, { method: 'PATCH', body: { version: legacy.version, action: 'confirm-payment' } });
  assert.equal(receipt.data.status, 'pending');
  assert.equal(receipt.data.paymentStatus, 'confirmed');
});

test('login uses an expiring, single-use code and can be required for checkout', async t => {
  const { browser, manager, post } = await fixture(t);
  const buyer = browser();
  const { client } = await manager();
  await post(buyer, '/api/session/guest');
  const { draft, version } = (await client('/api/admin/site')).data;
  draft.checkout.requireLogin = true;
  const saved = await client('/api/admin/site', { method: 'PUT', body: { draft, version } });
  await post(client, '/api/admin/site/publish', { version: saved.data.version });
  const service = draft.services.find(item => item.id === 'goods-266');
  const plan = service.plans[0];
  const order = { requestId: randomUUID(), serviceId: service.id, planId: plan.id, expectedTotal: plan.priceCents, quantity: 1, gameId: '123456', platform: service.platforms[0], addonIds: [] };
  assert.equal((await post(buyer, '/api/orders', order)).data.code, 'login_required');
  const phone = '19900000000';
  const code = await post(buyer, '/api/auth/otp', { phone });
  assert.match(code.data.developmentCode, /^\d{6}$/);
  const input = { phone, code: code.data.developmentCode, agreed: true };
  assert.equal((await post(buyer, '/api/auth/login', { ...input, agreed: false })).status, 422);
  assert.equal((await post(buyer, '/api/auth/login', input)).data.account.phone, '199****0000');
  assert.equal((await post(buyer, '/api/auth/login', input)).status, 401);
  assert.equal((await post(buyer, '/api/orders', order)).data.status, 'unpaid');
  assert.equal((await post(buyer, '/api/auth/logout')).status, 200);
  assert.equal((await buyer('/api/orders')).data.items.length, 0);
});
