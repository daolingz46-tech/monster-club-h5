<script setup>
import { ref } from 'vue';
import { Bell, ChevronRight, ClipboardList } from '@lucide/vue';
import { content } from '../content/store.js';
import { orders } from '../orders.js';
import EmptyState from '../components/EmptyState.vue';

const tab = ref(content.value.theme.style === 'reference' ? 'system' : 'orders');
</script>

<template>
  <div v-if="content.theme.style === 'reference'" class="reference-home reference-messages">
    <h1 class="sr-only">消息</h1>
    <div class="reference-category-tabs" role="group" aria-label="消息类型">
      <button type="button" :aria-pressed="tab === 'system'" @click="tab = 'system'">官方消息</button>
      <button type="button" :aria-pressed="tab === 'orders'" @click="tab = 'orders'">会话消息</button>
    </div>
    <section v-if="tab === 'system'" class="reference-message-system"><span class="reference-message-icon"><Bell :size="22" /></span><div><h2>系统消息</h2><p>暂无消息</p></div></section>
    <div v-else-if="orders.length" class="profile-actions reference-conversations">
      <RouterLink v-for="order in orders" :key="order.id" class="profile-row" :to="{ name: 'orders', query: { created: order.id } }"><ClipboardList :size="20" /><span>{{ order.serviceTitle }}</span><ChevronRight :size="18" /></RouterLink>
    </div>
    <EmptyState v-else title="暂无消息" />
  </div>
  <div v-else class="page-stack article-page">
    <header class="page-heading"><h1>消息</h1></header>
    <div class="filter-chips" role="group" aria-label="消息类型">
      <button type="button" class="filter-chip" :aria-pressed="tab === 'orders'" @click="tab = 'orders'">订单消息</button>
      <button type="button" class="filter-chip" :aria-pressed="tab === 'system'" @click="tab = 'system'">系统消息</button>
    </div>
    <div v-if="tab === 'orders' && orders.length" class="profile-actions">
      <RouterLink v-for="order in orders" :key="order.id" class="profile-row" :to="{ name: 'orders', query: { created: order.id } }"><ClipboardList :size="21" /><span>{{ order.serviceTitle }}</span><ChevronRight :size="19" /></RouterLink>
    </div>
    <EmptyState v-else title="暂无消息" />
  </div>
</template>
