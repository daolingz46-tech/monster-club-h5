import { randomUUID } from 'node:crypto';
import { feedbackStatuses, memberCanServe, orderStatuses } from '../src/commerce.js';
import { validateContent } from '../src/content/schema.js';
import { maskedPhone } from './auth.js';
import { publishedSite, timestamp, transaction } from './db.js';
import { bytes, HttpError, text } from './http.js';
import { imageTypes, uploadExtension } from './media.js';

const uuidPattern = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const orderSelect = `SELECT o.*, flow.order_id AS flow_id, flow.paid_at, flow.accepted_marked_at,
    pay.uploaded_at AS payment_proof_at, accept.uploaded_at AS acceptance_proof_at, buyer.phone AS buyer_phone
  FROM orders AS o JOIN customers AS buyer ON buyer.id = o.buyer_id
  LEFT JOIN order_workflow AS flow ON flow.order_id = o.id
  LEFT JOIN order_proofs AS pay ON pay.order_id = o.id AND pay.kind = 'payment'
  LEFT JOIN order_proofs AS accept ON accept.order_id = o.id AND accept.kind = 'acceptance'`;
const terminal = new Set(['completed', 'cancelled']);
const legacyStatusActions = { accepted: 'confirm-acceptance', serving: 'confirm-acceptance', completed: 'complete', cancelled: 'cancel' };
const proofBytesLimit = 5 * 1024 * 1024;
const proofPartSize = 512 * 1024;

function currentContent(db) {
  return validateContent(JSON.parse(publishedSite(db).published));
}

function paymentStatus(row) {
  if (row.paid_at) return 'confirmed';
  if (row.payment_proof_at) return 'submitted';
  return row.flow_id ? 'unpaid' : 'unknown';
}

function canUploadAcceptanceProof(row) {
  return row.status === 'serving' && Boolean(row.paid_at) && !row.accepted_marked_at;
}

function canCancel(row) {
  return !row.paid_at && !row.payment_proof_at && (row.status === 'unpaid' || row.status === 'pending' && !row.flow_id);
}

function adminActions(row) {
  if (terminal.has(row.status)) return [];
  const actions = [];
  if (!row.paid_at) actions.push('confirm-payment');
  if (row.paid_at && (row.status === 'pending' || row.status === 'accepted')) actions.push('confirm-acceptance');
  if (canUploadAcceptanceProof(row) && row.acceptance_proof_at) actions.push('mark-accepted');
  if (row.status === 'serving' && row.accepted_marked_at) actions.push('complete');
  return [...actions, 'cancel'];
}

function orderDto(row, admin = false) {
  const path = `/api/${admin ? 'admin/' : ''}orders/${row.id}/proofs`;
  const proof = (kind, uploadedAt) => uploadedAt ? { url: `${path}/${kind}?version=${row.version}`, uploadedAt } : null;
  return {
    ...JSON.parse(row.contents),
    id: row.id,
    status: row.status,
    assigneeId: row.assignee_id,
    assignee: row.assignee_name,
    version: row.version,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    paymentStatus: paymentStatus(row),
    paidAt: row.paid_at ?? null,
    acceptedMarkedAt: row.accepted_marked_at ?? null,
    paymentProof: proof('payment', row.payment_proof_at),
    acceptanceProof: admin || row.accepted_marked_at ? proof('acceptance', row.acceptance_proof_at) : null,
    canUploadPaymentProof: row.status === 'unpaid' && !row.paid_at,
    canCancel: canCancel(row),
    ...(admin ? { buyerPhone: maskedPhone(row.buyer_phone), availableActions: adminActions(row), canUploadAcceptanceProof: canUploadAcceptanceProof(row) } : {}),
  };
}

function feedbackDto(row) {
  return { id: row.id, orderId: row.order_id, body: row.body, reply: row.reply, status: row.status, version: row.version, createdAt: row.created_at, updatedAt: row.updated_at };
}

function findOrder(db, id, customerId) {
  const row = customerId ? db.prepare(`${orderSelect} WHERE o.id = ? AND o.buyer_id = ?`).get(id, customerId) : db.prepare(`${orderSelect} WHERE o.id = ?`).get(id);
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
    const existing = db.prepare(`${orderSelect} WHERE o.buyer_id = ? AND o.request_id = ?`).get(customer.id, input.requestId);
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
    db.prepare("INSERT INTO orders (id, buyer_id, request_id, contents, status, created_at, updated_at) VALUES (?, ?, ?, ?, 'unpaid', ?, ?)")
      .run(id, customer.id, input.requestId, JSON.stringify(snapshot), time, time);
    db.prepare('INSERT INTO order_workflow (order_id) VALUES (?)').run(id);
    message(db, id, 'system', '订单已创建，等待付款。');
    return orderDto(findOrder(db, id, customer.id));
  });
}

export function customerOrders(db, id, paging, status) {
  if (status && !Object.hasOwn(orderStatuses, status)) throw new HttpError(422, '订单状态不正确。');
  if (!id) return { items: [], page: paging.page, more: false };
  const rows = db.prepare(`${orderSelect} WHERE o.buyer_id = ? AND (? = '' OR o.status = ?)
    ORDER BY o.created_at DESC, o.id DESC LIMIT ? OFFSET ?`).all(id, status, status, paging.limit + 1, paging.offset);
  return { items: rows.slice(0, paging.limit).map(row => orderDto(row)), page: paging.page, more: rows.length > paging.limit };
}

export function adminOrders(db, paging, status) {
  const paymentReview = status === 'payment-review';
  if (status && !paymentReview && !Object.hasOwn(orderStatuses, status)) throw new HttpError(422, '订单状态不正确。');
  const statusFilter = paymentReview ? 'unpaid' : status;
  const reviewFilter = paymentReview ? 'AND pay.uploaded_at IS NOT NULL AND flow.paid_at IS NULL' : '';
  const rows = db.prepare(`${orderSelect} WHERE (? = '' OR o.status = ?) ${reviewFilter}
    ORDER BY o.created_at DESC, o.id DESC LIMIT ? OFFSET ?`).all(statusFilter, statusFilter, paging.limit + 1, paging.offset);
  return { items: rows.slice(0, paging.limit).map(row => orderDto(row, true)), page: paging.page, more: rows.length > paging.limit };
}

export function orderDetails(db, id, customerId) {
  return orderDto(findOrder(db, id, customerId), !customerId);
}

export function cancelOrder(db, id, customerId) {
  return transaction(db, () => {
    const row = findOrder(db, id, customerId);
    if (row.status === 'cancelled') return orderDto(row);
    if (!canCancel(row)) throw new HttpError(409, '付款凭证已提交或俱乐部已接单，请联系俱乐部处理取消。');
    db.prepare("UPDATE orders SET status = 'cancelled', version = version + 1, updated_at = ? WHERE id = ?").run(timestamp(), id);
    message(db, id, 'system', '买家已取消订单。');
    return orderDto(findOrder(db, id, customerId));
  });
}

function checkOrderVersion(row, version) {
  if (row.version !== version) throw new HttpError(409, '订单已更新。请刷新后重试。', 'stale_order');
}

function applyOrderAction(db, row, action, now) {
  switch (action) {
    case 'confirm-payment':
      db.prepare(`INSERT INTO order_workflow (order_id, paid_at) VALUES (?, ?)
        ON CONFLICT (order_id) DO UPDATE SET paid_at = excluded.paid_at`).run(row.id, now);
      message(db, row.id, 'system', '俱乐部已核实收款。');
      return row.status === 'unpaid' ? 'pending' : row.status;
    case 'confirm-acceptance':
      message(db, row.id, 'system', '俱乐部已确认接单，订单进入服务中。');
      return 'serving';
    case 'mark-accepted':
      db.prepare('UPDATE order_workflow SET accepted_marked_at = ? WHERE order_id = ?').run(now, row.id);
      message(db, row.id, 'system', '俱乐部已确认接单截图，订单标记为「服务中 · 已接单」。');
      return 'serving';
    case 'complete':
      message(db, row.id, 'system', '服务已结单。');
      return 'completed';
    case 'cancel':
      message(db, row.id, 'system', row.paid_at ? '俱乐部已取消订单。若需退款，请与俱乐部联系。' : '俱乐部已取消订单。');
      return 'cancelled';
    default:
      return row.status;
  }
}

export function updateOrder(db, id, input) {
  return transaction(db, () => {
    const row = findOrder(db, id);
    checkOrderVersion(row, input.version);
    const legacyStatus = input.status !== undefined && input.status !== row.status;
    const action = input.action ?? (legacyStatus && Object.hasOwn(legacyStatusActions, input.status) ? legacyStatusActions[input.status] : undefined);
    if ((action !== undefined || legacyStatus) && !adminActions(row).includes(action)) {
      throw new HttpError(422, '订单当前无法执行这个操作，请核对付款、接单和截图状态。', 'invalid_order_action');
    }
    const assigneeId = input.assigneeId === undefined ? row.assignee_id : text(input.assigneeId, '打手编号', 64, { optional: true });
    let assigneeName = row.assignee_name;
    if (assigneeId !== row.assignee_id) {
      if (terminal.has(row.status) || action === 'cancel' || action === 'complete') throw new HttpError(409, '已结束的订单无法重新派单。');
      const config = currentContent(db);
      const assignee = config.members.find(item => item.id === assigneeId);
      if (assigneeId && !assignee) throw new HttpError(422, '请选择当前配置里的打手。');
      assigneeName = assignee?.name ?? '';
    }
    if (!action && assigneeId === row.assignee_id) return orderDto(row, true);
    const now = timestamp();
    const status = applyOrderAction(db, row, action, now);
    db.prepare('UPDATE orders SET status = ?, assignee_id = ?, assignee_name = ?, version = version + 1, updated_at = ? WHERE id = ?')
      .run(status, assigneeId, assigneeName, now, id);
    if (assigneeId !== row.assignee_id) message(db, id, 'system', assigneeName ? `俱乐部已安排打手「${assigneeName}」。` : '俱乐部已撤回打手安排。');
    return orderDto(findOrder(db, id), true);
  });
}

function checkProofUpload(row, version, kind) {
  checkOrderVersion(row, version);
  if (kind === 'payment' && row.status === 'unpaid' && !row.paid_at) return;
  if (kind === 'acceptance' && canUploadAcceptanceProof(row)) return;
  throw new HttpError(422, kind === 'payment' ? '只有待付款订单可以上传付款凭证。' : '订单进入服务中后可以上传接单截图，标记已接单后截图锁定。');
}

export async function uploadOrderProof(db, id, customerId, kind, version, request) {
  checkProofUpload(findOrder(db, id, customerId), version, kind);
  const data = await bytes(request, proofBytesLimit);
  const mime = imageTypes[uploadExtension(data)];
  return transaction(db, () => {
    const row = findOrder(db, id, customerId);
    checkProofUpload(row, version, kind);
    const now = timestamp();
    db.prepare('DELETE FROM order_proofs WHERE order_id = ? AND kind = ?').run(id, kind);
    db.prepare('INSERT INTO order_proofs VALUES (?, ?, ?, ?, ?)').run(id, kind, mime, data.length, now);
    const insert = db.prepare('INSERT INTO order_proof_parts VALUES (?, ?, ?, ?)');
    for (let offset = 0; offset < data.length; offset += proofPartSize) {
      insert.run(id, kind, offset, data.subarray(offset, offset + proofPartSize));
    }
    db.prepare('UPDATE orders SET version = version + 1, updated_at = ? WHERE id = ?').run(now, id);
    message(db, id, 'system', kind === 'payment' ? '买家已提交付款凭证，等待俱乐部核验。' : '俱乐部已上传接单截图。');
    return orderDto(findOrder(db, id, customerId), !customerId);
  });
}

export function readOrderProof(db, id, customerId, kind, head) {
  const row = findOrder(db, id, customerId);
  if (customerId && kind === 'acceptance' && !row.accepted_marked_at) throw new HttpError(404, '这笔订单还没有这张凭证。');
  const proof = db.prepare('SELECT mime_type, size FROM order_proofs WHERE order_id = ? AND kind = ?').get(id, kind);
  if (!proof) throw new HttpError(404, '这笔订单还没有这张凭证。');
  const parts = head ? [] : db.prepare('SELECT data FROM order_proof_parts WHERE order_id = ? AND kind = ? ORDER BY position').all(id, kind);
  const data = head ? null : Buffer.concat(parts.map(part => Buffer.from(part.data)));
  return new Response(data, { headers: {
    'Content-Type': proof.mime_type,
    'Content-Length': String(proof.size),
    'Cache-Control': 'private, no-store',
    'Cross-Origin-Resource-Policy': 'same-origin',
    'X-Content-Type-Options': 'nosniff',
  } });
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
