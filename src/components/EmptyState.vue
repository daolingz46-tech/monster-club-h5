<script setup>
import { PackageOpen } from '@lucide/vue';

defineProps({
  title: { type: String, required: true },
  description: { type: String, default: '' },
});
</script>

<template>
  <div class="empty-state">
    <span class="panel-icon"><PackageOpen :size="25" /></span>
    <h2>{{ title }}</h2>
    <p v-if="description">{{ description }}</p>
    <slot />
  </div>
</template>
