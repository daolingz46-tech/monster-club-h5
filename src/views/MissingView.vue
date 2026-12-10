<script setup>
import { ArrowRight } from '@lucide/vue';
import EmptyState from '../components/EmptyState.vue';
</script>

<template>
  <div class="page-stack">
    <EmptyState title="找不到这个页面">
      <RouterLink :to="{ name: 'home' }" class="button button-primary">返回首页 <ArrowRight :size="17" /></RouterLink>
    </EmptyState>
  </div>
</template>
