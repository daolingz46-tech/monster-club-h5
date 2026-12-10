<script setup>
import { computed, inject, ref } from 'vue';
import { useRoute } from 'vue-router';
import { ArrowLeft } from '@lucide/vue';
import { content } from '../content/store.js';
import EmptyState from '../components/EmptyState.vue';

const route = useRoute();
const openSupport = inject('openSupport');
const activity = computed(() => content.value.posts.find(post => post.id === 'activity'));
const note = ref('');
const feedback = ref('');

function save() {
  const text = note.value.trim();
  if (!text) return;
  try {
    localStorage.setItem('club-storefront.feedback-draft.v1', text);
    feedback.value = '反馈已存为本地草稿。';
  } catch {
    feedback.value = '未能保存反馈草稿。';
  }
}
</script>

<template>
  <div class="page-stack article-page">
    <RouterLink :to="{ name: 'home' }" class="back-link"><ArrowLeft :size="17" /> 首页</RouterLink>
    <article v-if="route.name === 'activities' && activity" class="reading-panel article">
      <h1>{{ activity.title }}</h1><p class="long-text">{{ activity.body }}</p>
    </article>
    <form v-else-if="route.name === 'feedback'" class="reading-panel" @submit.prevent="save">
      <header class="page-heading"><h1>反馈问题</h1></header>
      <label class="field"><span>问题说明</span><textarea v-model="note" rows="4" maxlength="600" required /></label>
      <p v-if="feedback" role="status" class="feedback">{{ feedback }}</p>
      <button class="button button-primary" type="submit">保存草稿</button>
    </form>
    <EmptyState v-else :title="route.name === 'download' ? '下载怪兽 App' : '暂无活动'" description="此入口由俱乐部配置。">
      <button type="button" class="button button-secondary" @click="openSupport">联系客服</button>
    </EmptyState>
  </div>
</template>
