<script setup>
import { ArrowUpRight, NotebookText } from '@lucide/vue';

defineProps({ post: { type: Object, required: true } });
</script>

<template>
  <RouterLink :to="{ name: 'updates', params: { id: post.id } }" class="post-row">
    <span class="post-icon"><NotebookText :size="19" /></span>
    <span class="post-preview"><strong>{{ post.title }}</strong><span v-if="post.summary">{{ post.summary }}</span></span>
    <time :datetime="post.date">{{ post.date }}</time>
    <ArrowUpRight class="post-arrow" :size="18" />
  </RouterLink>
</template>
