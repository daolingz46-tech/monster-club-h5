<script setup>
import { ArrowUpRight } from '@lucide/vue';
import ImageDropZone from './ImageDropZone.vue';

defineProps({
  label: { type: String, required: true },
  proof: { type: Object, default: null },
  canUpload: Boolean,
  busy: Boolean,
  uploading: Boolean,
});
const emit = defineEmits(['upload']);
</script>

<template>
  <section class="order-proof" :aria-label="label">
    <h3>{{ label }}</h3>
    <ImageDropZone v-if="canUpload" :label="label" :file-label="`选择${label}`" :src="proof?.url" :max-megabytes="5" can-upload :busy="busy" :uploading="uploading" @select="emit('upload', $event)" />
    <a v-if="proof" class="order-proof-preview" :href="proof.url" :aria-label="`查看${label}`" target="_blank" rel="noopener noreferrer">
      <img v-if="!canUpload" :src="proof.url" :alt="label" loading="lazy" />
      <span>查看{{ label }} <ArrowUpRight :size="14" /></span>
    </a>
  </section>
</template>
