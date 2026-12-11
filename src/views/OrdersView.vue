<script setup>
import { computed, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import { ArrowRight, CheckCircle2 } from '@lucide/vue';
import { cancelOrder, loadOrders, orderPage, orders } from '../orders.js';
import { backendEnabled } from '../backend.js';
import { orderStatuses } from '../commerce.js';
import { orderStatusLabel, shortOrderNumber } from '../order-display.js';
import { formatPrice } from '../shop.js';
import EmptyState from '../components/EmptyState.vue';

const route = useRoute();
const feedback = ref('');
const filters = backendEnabled ? { all: '全部', ...orderStatuses } : { all: '全部', pending: '待联系', cancelled: '已取消' };
const routeFilter = () => typeof route.query.status === 'string' && Object.hasOwn(filters, route.query.status) ? route.query.status : 'all';
const filter = ref(routeFilter());
const busy = ref(false);
const failed = ref(false);
const loadError = ref('');
const loaded = ref(!backendEnabled);
const visibleOrders = computed(() => loaded.value ? orders.value.filter(order => filter.value === 'all' || order.status === filter.value) : []);
const justCreated = computed(() => orders.value.some(order => order.id === route.query.created));
const dateFormat = new Intl.DateTimeFormat('zh-CN', { dateStyle: 'medium', timeStyle: 'short' });
let lastLoad = 0;
let requestedPage = 1;

async function load(page = 1) {
  if (!backendEnabled) return;
  const operation = ++lastLoad;
  requestedPage = page;
  busy.value = true;
  try {
    await loadOrders(page, filter.value === 'all' ? '' : filter.value);
    if (operation === lastLoad) { loaded.value = true; loadError.value = ''; }
  } catch (error) { if (operation === lastLoad) loadError.value = error.message; }
  finally { if (operation === lastLoad) busy.value = false; }
}

watch(() => route.query.status, () => { filter.value = routeFilter(); });
watch(filter, () => {
  feedback.value = '';
  loadError.value = '';
  loaded.value = !backendEnabled;
  load();
}, { immediate: true });

async function cancel(id) {
  if (busy.value) return;
  busy.value = true;
  try {
    await cancelOrder(id);
    failed.value = false;
    feedback.value = backendEnabled ? '订单已取消。' : '已取消这个演示订单。';
    if (backendEnabled && filter.value === 'pending') await load();
  } catch (error) {
    failed.value = true;
    feedback.value = backendEnabled ? error.message : '取消失败。请检查浏览器存储后重试。';
  } finally { busy.value = false; }
}
</script>

<template>
  <div class="page-stack orders-page">
    <header class="page-heading"><h1>我的订单</h1><p v-if="!backendEnabled">查看此浏览器里保存的演示订单。</p></header>
    <p v-if="justCreated" class="feedback success" role="status"><CheckCircle2 :size="19" /> {{ backendEnabled ? '订单已提交。' : '演示订单已生成。' }}</p>
    <p v-if="feedback" class="feedback" :class="{ error: failed }" :role="failed ? 'alert' : 'status'">{{ feedback }}</p>
    <section v-if="loadError" class="reading-panel">
      <p class="feedback error" role="alert">订单加载失败。{{ loadError }}{{ visibleOrders.length ? ' 下方为上次加载的数据。' : '' }}</p>
      <button type="button" class="button button-secondary" :disabled="busy" @click="load(requestedPage)">{{ busy ? '正在重试…' : '重新加载订单' }}</button>
    </section>
    <div class="filter-chips" aria-label="订单状态">
      <button v-for="(label, key) in filters" :key="key" type="button" class="filter-chip" :aria-pressed="filter === key" :disabled="busy" @click="filter = key">{{ label }}</button>
    </div>
    <div v-if="visibleOrders.length" class="order-list">
      <article v-for="order in visibleOrders" :key="order.id" class="order-card" :class="{ highlighted: order.id === route.query.created }">
        <header><span>订单 {{ shortOrderNumber(order.id) }}</span><span class="status-tag" :class="{ active: order.status === 'pending' }">{{ backendEnabled ? orderStatusLabel(order) : filters[order.status] }}</span></header>
        <div class="order-main"><div><h2>{{ order.serviceTitle }}</h2><p>{{ order.planName }} × {{ order.quantity }}</p></div><span class="price"><small>¥</small>{{ formatPrice(order.totalCents) }}</span></div>
        <p v-if="order.platform" class="order-note">游戏区服 · {{ order.platform }}</p>
        <p v-if="order.preferredMember" class="order-note">意向队友 · {{ order.preferredMember }}</p>
        <p v-if="order.assignee" class="order-note">接单打手 · {{ order.assignee }}</p>
        <p v-if="order.addons?.length" class="order-note">附加服务 · {{ order.addons.map(addon => addon.name).join('、') }}</p>
        <p v-if="order.note" class="order-note">备注 · {{ order.note }}</p>
        <footer><time :datetime="order.createdAt">{{ dateFormat.format(new Date(order.createdAt)) }}</time><RouterLink v-if="backendEnabled" :to="{ name: 'order', params: { id: order.id } }" class="button button-quiet">{{ order.status === 'unpaid' && order.paymentStatus !== 'submitted' ? '付款与凭证' : '订单详情' }}</RouterLink><button v-if="backendEnabled ? order.canCancel : order.status === 'pending'" class="button button-quiet" type="button" :disabled="busy" @click="cancel(order.id)">取消订单</button></footer>
      </article>
    </div>
    <EmptyState v-else-if="loaded && !busy && !loadError" title="这个状态下暂无订单">
      <RouterLink :to="{ name: 'services' }" class="button button-primary">去挑选服务 <ArrowRight :size="17" /></RouterLink>
    </EmptyState>
    <p v-else-if="!loadError" role="status" class="feedback">正在读取订单…</p>
    <div v-if="backendEnabled && (orderPage.page > 1 || orderPage.more)" class="admin-paging">
      <button type="button" class="button button-quiet" :disabled="busy || orderPage.page <= 1" @click="load(orderPage.page - 1)">上一页</button>
      <span>第 {{ orderPage.page }} 页</span>
      <button type="button" class="button button-quiet" :disabled="busy || !orderPage.more" @click="load(orderPage.page + 1)">下一页</button>
    </div>
  </div>
</template>
