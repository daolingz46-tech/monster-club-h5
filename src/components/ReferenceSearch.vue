<script setup>
import { inject } from 'vue';
import { Headset, Search, X } from '@lucide/vue';

const keyword = defineModel({ type: String, required: true });
const emit = defineEmits(['search']);
const openSupport = inject('openSupport');

function clear() {
  keyword.value = '';
  emit('search', '');
}
</script>

<template>
  <form class="reference-search-row" role="search" @submit.prevent="emit('search', keyword.trim())">
    <div class="reference-search-bar">
      <button type="submit" aria-label="搜索商品"><Search :size="17" /></button>
      <input v-model="keyword" type="search" placeholder="搜索你喜欢的单子" maxlength="80" aria-label="搜索你喜欢的单子" enterkeyhint="search" />
      <button v-if="keyword" type="button" aria-label="清除搜索" @click="clear"><X :size="16" /></button>
    </div>
    <button type="button" class="reference-search-support" aria-label="联系客服" aria-haspopup="dialog" @click="openSupport"><Headset :size="21" /></button>
  </form>
</template>
