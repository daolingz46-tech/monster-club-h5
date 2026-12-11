<script setup>
import { computed, onMounted, ref } from 'vue';
import { Bell, ChevronRight, ClipboardList } from '@lucide/vue';
import { content } from '../content/store.js';
import { loadOrders, orders } from '../orders.js';
import { backendEnabled } from '../backend.js';
import EmptyState from '../components/EmptyState.vue';
import PostRow from '../components/PostRow.vue';

const tab = ref(content.value.theme.style === 'reference' ? 'system' : 'orders');
const error = ref('');
const official = computed(() => content.value.posts.filter(post => post.official).sort((first, second) => second.date.localeCompare(first.date)));
const orderLink = order => backendEnabled ? { name: 'order', params: { id: order.id } } : { name: 'orders', query: { created: order.id } };
onMounted(() => loadOrders().catch(failure => { error.value = failure.message; }));
</script>

<template>
  <div v-if="content.theme.style === 'reference'" class="reference-home reference-messages">
    <h1 class="sr-only">消息</h1>
    <div class="reference-category-tabs" role="group" aria-label="消息类型">
      <button type="button" :aria-pressed="tab === 'system'" @click="tab = 'system'">官方消息</button>
      <button type="button" :aria-pressed="tab === 'orders'" @click="tab = 'orders'">会话消息</button>
    </div>
    <section v-if="tab === 'system'" aria-label="官方消息">
      <RouterLink v-for="post in official" :key="post.id" class="reference-message-system" :to="{ name: 'updates', params: { id: post.id } }"><span class="reference-message-icon"><Bell :size="22" /></span><div><h2>{{ post.title }}</h2><p>{{ post.summary || post.date }}</p></div></RouterLink>
      <div v-if="!official.length" class="reference-message-system"><span class="reference-message-icon"><Bell :size="22" /></span><div><h2>系统消息</h2><p>暂无消息</p></div></div>
    </section>
    <p v-else-if="error" class="feedback error" role="alert">{{ error }}</p>
    <div v-else-if="orders.length" class="profile-actions reference-conversations">
      <RouterLink v-for="order in orders" :key="order.id" class="profile-row" :to="orderLink(order)"><ClipboardList :size="20" /><span>{{ order.serviceTitle }}</span><ChevronRight :size="18" /></RouterLink>
    </div>
    <EmptyState v-else title="暂无消息" />
  </div>
  <div v-else class="page-stack article-page">
    <header class="page-heading"><h1>消息</h1></header>
    <div class="filter-chips" role="group" aria-label="消息类型">
      <button type="button" class="filter-chip" :aria-pressed="tab === 'orders'" @click="tab = 'orders'">订单消息</button>
      <button type="button" class="filter-chip" :aria-pressed="tab === 'system'" @click="tab = 'system'">系统消息</button>
    </div>
    <div v-if="tab === 'system' && official.length" class="post-list"><PostRow v-for="post in official" :key="post.id" :post="post" /></div>
    <p v-else-if="tab === 'orders' && error" class="feedback error" role="alert">{{ error }}</p>
    <div v-else-if="tab === 'orders' && orders.length" class="profile-actions">
      <RouterLink v-for="order in orders" :key="order.id" class="profile-row" :to="orderLink(order)"><ClipboardList :size="21" /><span>{{ order.serviceTitle }}</span><ChevronRight :size="19" /></RouterLink>
    </div>
    <EmptyState v-else title="暂无消息" />
  </div>
</template>
