import { shallowRef } from 'vue';
import { api, backendEnabled, ensureCustomer } from './backend.js';

const orderPrefix = 'club-storefront.order.v1.';

function readOrders() {
  const orders = [];
  try {
    for (let index = 0; index < localStorage.length; index++) {
      const key = localStorage.key(index);
      if (!key?.startsWith(orderPrefix)) continue;
      try {
        const order = JSON.parse(localStorage.getItem(key));
        if (typeof order?.createdAt === 'string' && Number.isSafeInteger(order.totalCents)) orders.push(order);
      } catch {
        // An unreadable local order does not affect the other records.
      }
    }
  } catch {
    return [];
  }
  return orders.sort((first, second) => second.createdAt.localeCompare(first.createdAt));
}

export const orders = shallowRef(backendEnabled ? [] : readOrders());
export const orderPage = shallowRef({ page: 1, more: false });
let lastRead = 0;

export async function loadOrders(page = 1, status = '') {
  if (!backendEnabled) return;
  const operation = ++lastRead;
  const query = new URLSearchParams({ page, status });
  const result = await api(`/orders?${query}`);
  if (operation !== lastRead) return;
  orders.value = result.items;
  orderPage.value = { page: result.page, more: result.more };
}

export function clearOrders() {
  lastRead++;
  orders.value = [];
  orderPage.value = { page: 1, more: false };
}

export async function createOrder({ requestId, service, plan, quantity, note, gameId, platform, preferredMember, addons }) {
  const order = {
    id: crypto.randomUUID(),
    serviceId: service.id,
    serviceTitle: service.title,
    planName: plan.name,
    quantity,
    totalCents: plan.priceCents * quantity + addons.reduce((sum, addon) => sum + addon.priceCents, 0),
    note,
    gameId,
    platform,
    preferredMember: preferredMember?.name ?? '',
    addons: addons.map(addon => ({ name: addon.name, priceCents: addon.priceCents })),
    status: 'pending',
    createdAt: new Date().toISOString(),
  };
  if (backendEnabled) {
    await ensureCustomer();
    return api('/orders', {
      method: 'POST',
      body: { requestId, serviceId: service.id, planId: plan.id, quantity, note, gameId, platform, memberId: preferredMember?.id, addonIds: addons.map(addon => addon.id), expectedTotal: order.totalCents },
    });
  }
  localStorage.setItem(`${orderPrefix}${order.id}`, JSON.stringify(order));
  orders.value = readOrders();
  return order;
}

export async function cancelOrder(id) {
  if (backendEnabled) {
    const cancelled = await api(`/orders/${encodeURIComponent(id)}/cancel`, { method: 'POST' });
    orders.value = orders.value.map(order => order.id === id ? cancelled : order);
    return cancelled;
  }
  const key = `${orderPrefix}${id}`;
  const order = JSON.parse(localStorage.getItem(key));
  if (order?.status !== 'pending') return;
  localStorage.setItem(key, JSON.stringify({ ...order, status: 'cancelled' }));
  orders.value = readOrders();
}

window.addEventListener('storage', event => {
  if (backendEnabled) return;
  if (!event.key || event.key.startsWith(orderPrefix)) orders.value = readOrders();
});
