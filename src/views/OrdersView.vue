<script setup>
import { computed, ref } from 'vue';
import { useRoute } from 'vue-router';
import { ArrowRight, CheckCircle2 } from '@lucide/vue';
import { cancelOrder, orders } from '../orders.js';
import { formatPrice } from '../shop.js';
import EmptyState from '../components/EmptyState.vue';

const route = useRoute();
const filter = ref(typeof route.query.status === 'string' ? route.query.status : 'all');
const feedback = ref('');
const filters = { all: '全部', pending: '待联系', cancelled: '已取消' };
const visibleOrders = computed(() => orders.value.filter(order => filter.value === 'all' || order.status === filter.value));
const justCreated = computed(() => orders.value.some(order => order.id === route.query.created));
const dateFormat = new Intl.DateTimeFormat('zh-CN', { dateStyle: 'medium', timeStyle: 'short' });

function cancel(id) {
  try {
    cancelOrder(id);
    feedback.value = '已取消这个演示订单。';
  } catch {
    feedback.value = '取消失败。请检查浏览器存储后重试。';
  }
}
</script>

<template>
  <div class="page-stack orders-page">
    <header class="page-heading"><h1>我的订单</h1><p>查看此浏览器里保存的演示订单。</p></header>
    <p v-if="justCreated" class="feedback success" role="status"><CheckCircle2 :size="19" /> 演示订单已生成。</p>
    <p v-if="feedback" class="feedback" role="status">{{ feedback }}</p>
    <div class="filter-chips" aria-label="订单状态">
      <button v-for="(label, key) in filters" :key="key" type="button" class="filter-chip" :aria-pressed="filter === key" @click="filter = key">{{ label }}</button>
    </div>
    <div v-if="visibleOrders.length" class="order-list">
      <article v-for="order in visibleOrders" :key="order.id" class="order-card" :class="{ highlighted: order.id === route.query.created }">
        <header><span>订单 {{ order.id.slice(0, 8).toUpperCase() }}</span><span class="status-tag" :class="{ active: order.status === 'pending' }">{{ filters[order.status] }}</span></header>
        <div class="order-main"><div><h2>{{ order.serviceTitle }}</h2><p>{{ order.planName }} × {{ order.quantity }}</p></div><span class="price"><small>¥</small>{{ formatPrice(order.totalCents) }}</span></div>
        <p v-if="order.platform" class="order-note">游戏区服 · {{ order.platform }}</p>
        <p v-if="order.preferredMember" class="order-note">意向队友 · {{ order.preferredMember }}</p>
        <p v-if="order.addons?.length" class="order-note">附加服务 · {{ order.addons.map(addon => addon.name).join('、') }}</p>
        <p v-if="order.note" class="order-note">备注 · {{ order.note }}</p>
        <footer><time :datetime="order.createdAt">{{ dateFormat.format(new Date(order.createdAt)) }}</time><button v-if="order.status === 'pending'" class="button button-quiet" type="button" @click="cancel(order.id)">取消订单</button></footer>
      </article>
    </div>
    <EmptyState v-else title="这个状态下暂无订单">
      <RouterLink :to="{ name: 'services' }" class="button button-primary">去挑选服务 <ArrowRight :size="17" /></RouterLink>
    </EmptyState>
  </div>
</template>
