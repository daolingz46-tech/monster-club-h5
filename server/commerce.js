import { randomUUID } from 'node:crypto';
import { feedbackStatuses, memberCanServe, nextOrderStatuses, orderStatuses } from '../src/commerce.js';
import { validateContent } from '../src/content/schema.js';
import { maskedPhone } from './auth.js';
import { publishedSite, timestamp, transaction } from './db.js';
import { HttpError, text } from './http.js';

const uuidPattern = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;

function currentContent(db) {
  return validateContent(JSON.parse(publishedSite(db).published));
}

function orderDto(row) {
  return {
    ...JSON.parse(row.contents),
    id: row.id,
    status: row.status,
    assigneeId: row.assignee_id,
    assignee: row.assignee_name,
    version: row.version,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function feedbackDto(row) {
  return { id: row.id, orderId: row.order_id, body: row.body, reply: row.reply, status: row.status, version: row.version, createdAt: row.created_at, updatedAt: row.updated_at };
}

function findOrder(db, id, customerId) {
  const row = customerId ? db.prepare('SELECT * FROM orders WHERE id = ? AND buyer_id = ?').get(id, customerId) : db.prepare('SELECT * FROM orders WHERE id = ?').get(id);
  if (!row) throw new HttpError(404, '订单不存在。');
  return row;
}

function message(db, id, sender, body) {
  const createdAt = timestamp();
  const result = db.prepare('INSERT INTO messages (order_id, sender, body, created_at) VALUES (?, ?, ?, ?)').run(id, sender, body, createdAt);
  return { id: Number(result.lastInsertRowid), sender, body, createdAt };
}

export function createOrder(db, customer, input) {
  if (typeof input.requestId !== 'string' || !uuidPattern.test(input.requestId)) throw new HttpError(422, '订单请求编号无效。');
  return transaction(db, () => {
    const existing = db.prepare('SELECT * FROM orders WHERE buyer_id = ? AND request_id = ?').get(customer.id, input.requestId);
    if (existing) return orderDto(existing);
    const config = currentContent(db);
    if (!config.checkout.enabled) throw new HttpError(409, '俱乐部暂时暂停接单。', 'orders_closed');
    if (config.checkout.requireLogin && !customer.phone) throw new HttpError(401, '请先登录再提交订单。', 'login_required');

    const service = config.services.find(item => item.id === input.serviceId);
    const plan = service?.plans.find(item => item.id === input.planId);
    if (!service?.enabled || !plan) throw new HttpError(409, '这个商品或规格已更新，请重新选择。', 'product_changed');
    const quantity = input.quantity;
    if (!Number.isSafeInteger(quantity) || quantity < 1 || quantity > 20) throw new HttpError(422, '请选择 1 到 20 件商品。');
    const gameId = text(input.gameId, config.checkout.gameIdLabel, 40, { optional: config.theme.style !== 'reference' });
    const platform = text(input.platform, config.checkout.platformLabel, 80, { optional: !service.platforms.length });
    if (service.platforms.length && !service.platforms.includes(platform)) throw new HttpError(422, '请选择这个商品支持的区服。');
    const note = text(input.note, '下单备注', 240, { optional: true });

    const selected = input.addonIds ?? [];
    if (!Array.isArray(selected) || selected.length > service.addons.length || new Set(selected).size !== selected.length) throw new HttpError(422, '附加服务选项无效。');
    const addons = service.addons.filter(item => selected.includes(item.id));
    if (addons.length !== selected.length) throw new HttpError(409, '附加服务已更新，请重新选择。', 'product_changed');
    const totalCents = plan.priceCents * quantity + addons.reduce((sum, item) => sum + item.priceCents, 0);
    if (!Number.isSafeInteger(totalCents)) throw new HttpError(422, '订单金额超出范围。');
    if (input.expectedTotal !== totalCents) throw new HttpError(409, '价格已更新。请核对最新金额后再提交。', 'price_changed');

    const memberId = text(input.memberId, '意向打手', 64, { optional: true });
    const member = memberId ? config.members.find(item => item.id === memberId && memberCanServe(item, service, config.theme.style)) : undefined;
    if (memberId && !member) throw new HttpError(409, '这位打手当前不可约，请重新选择。', 'product_changed');
    const snapshot = {
      serviceId: service.id, serviceTitle: service.title, planId: plan.id, planName: plan.name,
      quantity, totalCents, note, gameId, platform,
      preferredMemberId: member?.id ?? '', preferredMember: member?.name ?? '',
      addons: addons.map(item => ({ id: item.id, name: item.name, priceCents: item.priceCents })),
    };
    const id = randomUUID();
    const time = timestamp();
    db.prepare("INSERT INTO orders (id, buyer_id, request_id, contents, status, created_at, updated_at) VALUES (?, ?, ?, ?, 'pending', ?, ?)")
      .run(id, customer.id, input.requestId, JSON.stringify(snapshot), time, time);
    message(db, id, 'system', '订单已提交，等待俱乐部接单。');
    return orderDto(findOrder(db, id, customer.id));
  });
}

export function customerOrders(db, id, paging, status) {
  if (status && !Object.hasOwn(orderStatuses, status)) throw new HttpError(422, '订单状态不正确。');
  if (!id) return { items: [], page: paging.page, more: false };
  const rows = db.prepare(`SELECT * FROM orders WHERE buyer_id = ? AND (? = '' OR status = ?)
    ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?`).all(id, status, status, paging.limit + 1, paging.offset);
  return { items: rows.slice(0, paging.limit).map(orderDto), page: paging.page, more: rows.length > paging.limit };
}

export function adminOrders(db, paging, status) {
  if (status && !Object.hasOwn(orderStatuses, status)) throw new HttpError(422, '订单状态不正确。');
  const rows = db.prepare(`SELECT orders.*, customers.phone FROM orders JOIN customers ON customers.id = orders.buyer_id
    WHERE (? = '' OR orders.status = ?) ORDER BY orders.created_at DESC, orders.id DESC LIMIT ? OFFSET ?`)
    .all(status, status, paging.limit + 1, paging.offset);
  return { items: rows.slice(0, paging.limit).map(row => ({ ...orderDto(row), buyerPhone: maskedPhone(row.phone) })), page: paging.page, more: rows.length > paging.limit };
}

export function orderDetails(db, id, customerId) {
  return orderDto(findOrder(db, id, customerId));
}

export function cancelOrder(db, id, customerId) {
  return transaction(db, () => {
    const row = findOrder(db, id, customerId);
    if (row.status === 'cancelled') return orderDto(row);
    if (row.status !== 'pending') throw new HttpError(409, '接单后请联系俱乐部处理取消。');
    db.prepare("UPDATE orders SET status = 'cancelled', version = version + 1, updated_at = ? WHERE id = ?").run(timestamp(), id);
    message(db, id, 'system', '买家已取消订单。');
    return orderDto(findOrder(db, id, customerId));
  });
}

export function updateOrder(db, id, input) {
  return transaction(db, () => {
    const row = findOrder(db, id);
    if (row.version !== input.version) throw new HttpError(409, '订单已更新。请刷新后重试。', 'stale_order');
    const status = input.status ?? row.status;
    if (!Object.hasOwn(orderStatuses, status) || status !== row.status && !nextOrderStatuses[row.status].includes(status)) {
      throw new HttpError(422, '该订单不能直接转到这个状态。');
    }
    const assigneeId = input.assigneeId === undefined ? row.assignee_id : text(input.assigneeId, '打手编号', 64, { optional: true });
    let assigneeName = row.assignee_name;
    if (assigneeId !== row.assignee_id) {
      if (row.status === 'cancelled' || row.status === 'completed') throw new HttpError(409, '已结束的订单无法重新派单。');
      const config = currentContent(db);
      const assignee = config.members.find(item => item.id === assigneeId);
      if (assigneeId && !assignee) throw new HttpError(422, '请选择当前配置里的打手。');
      assigneeName = assignee?.name ?? '';
    }
    if (status === row.status && assigneeId === row.assignee_id) return orderDto(row);
    db.prepare('UPDATE orders SET status = ?, assignee_id = ?, assignee_name = ?, version = version + 1, updated_at = ? WHERE id = ?')
      .run(status, assigneeId, assigneeName, timestamp(), id);
    if (status !== row.status) message(db, id, 'system', `订单状态已更新为「${orderStatuses[status]}」。`);
    if (assigneeId !== row.assignee_id) message(db, id, 'system', assigneeName ? `俱乐部已安排打手「${assigneeName}」。` : '俱乐部已撤回打手安排。');
    return orderDto(findOrder(db, id));
  });
}

export function orderMessages(db, id, customerId, before = 0) {
  findOrder(db, id, customerId);
  const rows = db.prepare('SELECT id, sender, body, created_at AS createdAt FROM messages WHERE order_id = ? AND (? = 0 OR id < ?) ORDER BY id DESC LIMIT 101')
    .all(id, before, before);
  return { items: rows.slice(0, 100).reverse(), more: rows.length > 100 };
}

export function addOrderMessage(db, id, customerId, body) {
  const value = text(body, '消息内容', 800);
  findOrder(db, id, customerId);
  return message(db, id, customerId ? 'customer' : 'staff', value);
}

export function createFeedback(db, customerId, input) {
  const value = text(input.body, '问题说明', 600);
  const orderId = text(input.orderId, '订单编号', 36, { optional: true });
  if (orderId) findOrder(db, orderId, customerId);
  const id = randomUUID();
  const time = timestamp();
  db.prepare('INSERT INTO feedback (id, buyer_id, order_id, body, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)')
    .run(id, customerId, orderId || null, value, time, time);
  return feedbackDto(db.prepare('SELECT * FROM feedback WHERE id = ?').get(id));
}

export function listFeedback(db, paging, customerId, status = '') {
  if (status && !Object.hasOwn(feedbackStatuses, status)) throw new HttpError(422, '反馈状态不正确。');
  const rows = db.prepare(`SELECT * FROM feedback WHERE (? = '' OR buyer_id = ?) AND (? = '' OR status = ?)
    ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?`).all(customerId, customerId, status, status, paging.limit + 1, paging.offset);
  return { items: rows.slice(0, paging.limit).map(feedbackDto), page: paging.page, more: rows.length > paging.limit };
}

export function updateFeedback(db, id, input) {
  const reply = text(input.reply, '处理回复', 800, { optional: true });
  const status = input.status;
  if (typeof status !== 'string' || !Object.hasOwn(feedbackStatuses, status)) throw new HttpError(422, '反馈状态不正确。');
  if (status === 'resolved' && !reply) throw new HttpError(422, '请先填写回复再标记为已回复。');
  if (!Number.isSafeInteger(input.version)) throw new HttpError(422, '反馈版本不正确。');
  const changed = db.prepare('UPDATE feedback SET status = ?, reply = ?, version = version + 1, updated_at = ? WHERE id = ? AND version = ?')
    .run(status, reply, timestamp(), id, input.version);
  const row = db.prepare('SELECT * FROM feedback WHERE id = ?').get(id);
  if (!row) throw new HttpError(404, '反馈不存在。');
  if (!changed.changes) throw new HttpError(409, '反馈已更新。请刷新后重试。');
  return feedbackDto(row);
}
