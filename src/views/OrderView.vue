<script setup>
import { onMounted, onUnmounted, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import { ArrowLeft, RefreshCw } from '@lucide/vue';
import { api, backendEnabled } from '../backend.js';
import { orderStatuses } from '../commerce.js';
import { formatPrice } from '../shop.js';
import EmptyState from '../components/EmptyState.vue';

const route = useRoute();
const order = ref(null);
const messages = ref([]);
const more = ref(false);
const body = ref('');
const error = ref('');
const sending = ref(false);
const loading = ref(false);
let sequence = 0;
let timer;
const date = new Intl.DateTimeFormat('zh-CN', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Asia/Shanghai' });

async function load({ before = 0, silent = false } = {}) {
  if (!backendEnabled || loading.value || sending.value) return;
  const id = String(route.params.id);
  const attempt = ++sequence;
  loading.value = true;
  try {
    const path = `/orders/${encodeURIComponent(id)}`;
    const [record, conversation] = await Promise.all([api(path), api(`${path}/messages?before=${before}`)]);
    if (attempt !== sequence) return;
    order.value = record;
    const all = new Map([...messages.value, ...conversation.items].map(item => [item.id, item]));
    messages.value = [...all.values()].sort((first, second) => first.id - second.id);
    if (before || all.size === conversation.items.length) more.value = conversation.more;
    error.value = '';
  } catch (failure) {
    if (attempt === sequence && (!silent || !order.value)) error.value = failure.message;
  } finally {
    if (attempt === sequence) loading.value = false;
  }
}

watch(() => route.params.id, () => {
  sequence++;
  loading.value = false;
  order.value = null;
  body.value = '';
  messages.value = [];
  more.value = false;
  load();
});

onMounted(() => {
  load();
  if (backendEnabled) timer = setInterval(() => { if (document.visibilityState === 'visible') load({ silent: true }); }, 8000);
});
onUnmounted(() => { sequence++; clearInterval(timer); });

async function send() {
  const id = order.value?.id;
  if (!id || sending.value || !body.value.trim()) return;
  sending.value = true;
  error.value = '';
  try {
    const result = await api(`/orders/${id}/messages`, { method: 'POST', body: { body: body.value } });
    if (order.value?.id === id) {
      if (!messages.value.some(item => item.id === result.id)) messages.value = [...messages.value, result];
      body.value = '';
    }
  } catch (failure) { error.value = failure.message; }
  finally { sending.value = false; }
}
</script>

<template>
  <div class="page-stack orders-page">
    <RouterLink :to="{ name: 'orders' }" class="back-link"><ArrowLeft :size="17" /> 我的订单</RouterLink>
    <header class="page-heading"><h1>订单会话</h1></header>
    <p v-if="error" class="feedback error" role="alert">{{ error }}</p>
    <EmptyState v-if="!backendEnabled" title="静态预览没有服务器会话" />
    <template v-else-if="order">
      <section class="reading-panel">
        <div class="admin-record-heading"><h2>{{ order.serviceTitle }}</h2><span class="status-tag">{{ orderStatuses[order.status] }}</span></div>
        <p class="long-text">{{ order.planName }} × {{ order.quantity }} · ¥{{ formatPrice(order.totalCents) }}</p>
        <p v-if="order.assignee" class="long-text">接单打手 · {{ order.assignee }}</p>
        <RouterLink :to="{ name: 'feedback', query: { order: order.id } }" class="section-link">反馈这笔订单</RouterLink>
      </section>
      <section class="reading-panel">
        <div class="admin-record-heading"><h2>与俱乐部沟通</h2><button type="button" class="icon-button" aria-label="刷新会话" :disabled="loading" @click="load()"><RefreshCw :size="17" /></button></div>
        <button v-if="more && messages.length" class="button button-quiet small-button" type="button" :disabled="loading" @click="load({ before: messages[0].id })">查看更多历史消息</button>
        <ol class="conversation-list">
          <li v-for="item in messages" :key="item.id" :data-sender="item.sender"><small>{{ { customer: '我', staff: '俱乐部', system: '订单通知' }[item.sender] }} · {{ date.format(new Date(item.createdAt)) }}</small><p>{{ item.body }}</p></li>
        </ol>
        <form class="conversation-form" @submit.prevent="send"><label class="field"><span>消息内容</span><textarea v-model="body" rows="2" maxlength="800" :disabled="sending" required /></label><button type="submit" class="button button-primary" :disabled="sending || !body.trim()">发送消息</button></form>
      </section>
    </template>
    <p v-else-if="loading" class="feedback" role="status">正在读取订单…</p>
  </div>
</template>
