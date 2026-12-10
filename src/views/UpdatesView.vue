<script setup>
import { computed } from 'vue';
import { useRoute } from 'vue-router';
import { ArrowLeft, ArrowRight } from '@lucide/vue';
import { content } from '../content/store.js';
import PostRow from '../components/PostRow.vue';
import EmptyState from '../components/EmptyState.vue';

const route = useRoute();
const posts = computed(() => [...content.value.posts].sort((first, second) => second.date.localeCompare(first.date)));
const post = computed(() => posts.value.find(item => item.id === route.params.id));
</script>

<template>
  <div class="page-stack article-page">
    <template v-if="route.params.id">
      <RouterLink :to="{ name: 'updates', params: { id: '' } }" class="back-link"><ArrowLeft :size="17" /> 俱乐部动态</RouterLink>
      <article v-if="post" class="reading-panel article">
        <time :datetime="post.date">{{ post.date }}</time>
        <h1>{{ post.title }}</h1>
        <p v-if="post.summary" class="article-summary">{{ post.summary }}</p>
        <p class="long-text">{{ post.body }}</p>
        <RouterLink :to="{ name: 'services' }" class="button button-primary">查看服务 <ArrowRight :size="17" /></RouterLink>
      </article>
      <EmptyState v-else title="这条动态已移除或不存在" />
    </template>
    <template v-else>
      <header class="page-heading"><h1>俱乐部动态</h1></header>
      <div v-if="posts.length" class="post-list"><PostRow v-for="item in posts" :key="item.id" :post="item" /></div>
      <EmptyState v-else title="暂无动态" />
    </template>
  </div>
</template>
