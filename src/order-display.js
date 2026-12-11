import { orderStatuses } from './commerce.js';

export const shortOrderNumber = id => id.slice(0, 8).toUpperCase();

export function orderStatusLabel(order) {
  if (order.status === 'unpaid' && order.paymentStatus === 'submitted') return '待核款';
  if (order.status === 'serving' && order.acceptedMarkedAt) return '服务中 · 已接单';
  return orderStatuses[order.status];
}
