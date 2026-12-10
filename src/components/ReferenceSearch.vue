<script setup>
import { inject } from 'vue';
import { Headset, Search, X } from '@lucide/vue';

const keyword = defineModel({ type: String, required: true });
const openSupport = inject('openSupport');
</script>

<template>
  <form class="reference-search-row" role="search" @submit.prevent>
    <label class="reference-search-bar">
      <span class="sr-only">搜索你喜欢的单子</span>
      <Search :size="17" />
      <input v-model="keyword" type="search" placeholder="搜索你喜欢的单子" maxlength="80" />
      <button v-if="keyword" type="button" aria-label="清除搜索" @click="keyword = ''"><X :size="16" /></button>
    </label>
    <button type="button" class="reference-search-support" aria-label="联系客服" aria-haspopup="dialog" @click="openSupport"><Headset :size="21" /></button>
  </form>
</template>
