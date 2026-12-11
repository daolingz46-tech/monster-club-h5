<script setup>
import { computed, inject, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import { ArrowLeft } from '@lucide/vue';
import { content } from '../content/store.js';
import { api, backendEnabled, ensureCustomer } from '../backend.js';
import { feedbackStatuses } from '../commerce.js';
import EmptyState from '../components/EmptyState.vue';

const route = useRoute();
const openSupport = inject('openSupport');
const activity = computed(() => content.value.posts.find(post => post.id === 'activity'));
const note = ref('');
const feedback = ref('');
const failed = ref(false);
const busy = ref(false);
const records = ref({ items: [], page: 1, more: false });

async function loadHistory(page = 1) {
  if (!backendEnabled || route.name !== 'feedback') return;
  try { records.value = await api(`/feedback?page=${page}`); }
  catch (error) { failed.value = true; feedback.value = error.message; }
}

watch(() => route.name, name => {
  if (name !== 'feedback') return;
  if (backendEnabled) loadHistory();
  else {
    try { note.value = localStorage.getItem('club-storefront.feedback-draft.v1') || ''; } catch {}
  }
}, { immediate: true });

async function save() {
  const text = note.value.trim();
  if (!text || busy.value) return;
  busy.value = true;
  failed.value = false;
  try {
    if (backendEnabled) {
      await ensureCustomer();
      await api('/feedback', { method: 'POST', body: { body: text, orderId: typeof route.query.order === 'string' ? route.query.order : undefined } });
      note.value = '';
      feedback.value = '反馈已提交给俱乐部。';
      await loadHistory();
    } else {
      localStorage.setItem('club-storefront.feedback-draft.v1', text);
      feedback.value = '反馈已存为本地草稿。';
    }
  } catch (error) {
    failed.value = true;
    feedback.value = backendEnabled ? error.message : '未能保存反馈草稿。';
  } finally { busy.value = false; }
}
</script>

<template>
  <div class="page-stack article-page">
    <RouterLink :to="{ name: 'home' }" class="back-link"><ArrowLeft :size="17" /> 首页</RouterLink>
    <article v-if="route.name === 'activities' && activity" class="reading-panel article">
      <h1>{{ activity.title }}</h1><p class="long-text">{{ activity.body }}</p>
    </article>
    <template v-else-if="route.name === 'feedback'">
    <form class="reading-panel" @submit.prevent="save">
      <header class="page-heading"><h1>反馈问题</h1></header>
      <p v-if="backendEnabled && route.query.order" class="result-count">关联订单 {{ String(route.query.order).slice(0, 8).toUpperCase() }}</p>
      <label class="field"><span>问题说明</span><textarea v-model="note" rows="4" maxlength="600" :disabled="busy" required /></label>
      <p v-if="feedback" :role="failed ? 'alert' : 'status'" class="feedback" :class="{ error: failed }">{{ feedback }}</p>
      <button class="button button-primary" type="submit" :disabled="busy">{{ backendEnabled ? '提交反馈' : '保存草稿' }}</button>
    </form>
    <section v-if="backendEnabled && records.items.length" class="feedback-history" aria-label="反馈记录">
      <h2>我的反馈</h2>
      <article v-for="item in records.items" :key="item.id" class="reading-panel">
        <header><small>{{ item.id.slice(0, 8).toUpperCase() }}</small><span class="status-tag">{{ feedbackStatuses[item.status] }}</span></header>
        <p class="long-text">{{ item.body }}</p>
        <p v-if="item.reply" class="long-text feedback-reply">俱乐部回复 · {{ item.reply }}</p>
      </article>
      <div v-if="records.page > 1 || records.more" class="admin-paging">
        <button class="button button-quiet" type="button" :disabled="records.page <= 1" @click="loadHistory(records.page - 1)">上一页</button>
        <span>第 {{ records.page }} 页</span>
        <button class="button button-quiet" type="button" :disabled="!records.more" @click="loadHistory(records.page + 1)">下一页</button>
      </div>
    </section>
    </template>
    <EmptyState v-else :title="route.name === 'download' ? '下载怪兽 App' : '暂无活动'" description="此入口由俱乐部配置。">
      <button type="button" class="button button-secondary" @click="openSupport">联系客服</button>
    </EmptyState>
  </div>
</template>
