<script setup>
import { ref } from 'vue';
import { ArrowUpRight, ImagePlus } from '@lucide/vue';

defineProps({
  label: { type: String, required: true },
  proof: { type: Object, default: null },
  canUpload: Boolean,
  busy: Boolean,
  uploading: Boolean,
});
const emit = defineEmits(['upload']);
const fileInput = ref();
const error = ref('');

function selectFile(event) {
  const file = event.target.files[0];
  event.target.value = '';
  error.value = '';
  if (!file) return;
  if (file.size > 5 * 1024 * 1024) { error.value = '图片最大支持 5 MB。'; return; }
  if (file.type && !['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(file.type)) {
    error.value = '请选择 PNG、JPEG、WebP 或 GIF 图片。';
    return;
  }
  emit('upload', file);
}
</script>

<template>
  <section class="order-proof">
    <h3>{{ label }}</h3>
    <a v-if="proof" class="order-proof-preview" :href="proof.url" target="_blank" rel="noopener noreferrer">
      <img :src="proof.url" :alt="label" loading="lazy" />
      <span>查看{{ label }} <ArrowUpRight :size="14" /></span>
    </a>
    <div v-if="canUpload" class="order-proof-controls">
      <input ref="fileInput" type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden :aria-label="`选择${label}`" @change="selectFile" />
      <button type="button" class="button button-secondary" :disabled="busy || uploading" @click="fileInput.click()">
        <ImagePlus :size="17" />{{ uploading ? '上传中…' : `${proof ? '更换' : '上传'}${label}` }}
      </button>
      <small>支持 PNG、JPEG、WebP、GIF，最大 5 MB</small>
    </div>
    <p v-if="error" class="feedback error" role="alert">{{ error }}</p>
  </section>
</template>
