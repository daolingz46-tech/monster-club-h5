<script setup>
import { ChevronLeft } from '@lucide/vue';

defineProps({ title: { type: String, required: true } });
defineEmits(['back']);
</script>

<template>
  <header class="reference-entry-bar">
    <button type="button" aria-label="返回" @click="$emit('back')"><ChevronLeft :size="21" :stroke-width="1.4" /></button>
    <span>{{ title }}</span>
  </header>
</template>
