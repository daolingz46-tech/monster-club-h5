import { shallowRef } from 'vue';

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

export const orders = shallowRef(readOrders());

export function createOrder({ service, plan, quantity, note, gameId, platform, preferredMember, addons }) {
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
  localStorage.setItem(`${orderPrefix}${order.id}`, JSON.stringify(order));
  orders.value = readOrders();
  return order;
}

export function cancelOrder(id) {
  const key = `${orderPrefix}${id}`;
  const order = JSON.parse(localStorage.getItem(key));
  if (order?.status !== 'pending') return;
  localStorage.setItem(key, JSON.stringify({ ...order, status: 'cancelled' }));
  orders.value = readOrders();
}

window.addEventListener('storage', event => {
  if (!event.key || event.key.startsWith(orderPrefix)) orders.value = readOrders();
});
