<script setup>
import { computed, inject, onBeforeUnmount, ref } from 'vue';
import { ExternalLink } from '@lucide/vue';
import { api } from '../backend.js';
import { assetUrl, previewAssetUrl } from '../shop.js';
import EditorField from './EditorField.vue';
import ImageDropZone from './ImageDropZone.vue';

const props = defineProps({
  label: { type: String, required: true },
  placeholder: { type: String, default: '/media/图片 或 HTTPS 地址' },
  fallback: { type: String, default: '' },
  upload: { type: Boolean, default: false },
});
const model = defineModel({ type: String, required: true });
const trackUpload = inject('trackContentImageUpload', () => {});
const busy = ref(false);
const notice = ref('');
const failed = ref(false);
let pendingUpload;

const localMedia = /^\/media\/[\p{L}\p{N}_./ -]+$/u;
const source = computed(() => {
  const path = model.value || props.fallback;
  if (localMedia.test(path) && !path.includes('..')) return path;
  try {
    const url = new URL(path);
    if (url.protocol === 'https:' && !url.username && !url.password) return url.href;
  } catch { /* Incomplete addresses are editable without loading them. */ }
  return '';
});
const preview = computed(() => source.value && previewAssetUrl(source.value));

onBeforeUnmount(() => { pendingUpload?.abort(); });

async function uploadImage(file) {
  if (busy.value) return;
  busy.value = true;
  failed.value = false;
  notice.value = '';
  const request = new AbortController();
  pendingUpload = request;
  trackUpload(1);
  try {
    const signal = AbortSignal.any([request.signal, AbortSignal.timeout(45_000)]);
    const uploaded = await api('/admin/media', { method: 'POST', body: file, signal });
    if (request.signal.aborted) return;
    model.value = uploaded.url;
    notice.value = '图片已上传，发布后顾客可见。';
  } catch (error) {
    if (request.signal.aborted) return;
    failed.value = true;
    notice.value = error.message;
  } finally {
    busy.value = false;
    pendingUpload = undefined;
    trackUpload(-1);
  }
}

function removeImage() {
  if (busy.value) return;
  model.value = '';
  failed.value = false;
  notice.value = props.fallback ? '已恢复默认图片。' : '已移除图片。';
}
</script>

<template>
  <section class="media-field" :aria-label="label">
    <h4 class="image-field-title">{{ label }}<small v-if="fallback && !model">默认图片</small></h4>
    <ImageDropZone :label="label" :file-label="`${label}文件`" :src="preview" :max-megabytes="12" :can-upload="upload" :uploading="busy" @select="uploadImage" />
    <div v-if="upload" class="image-field-settings">
      <a v-if="source" :href="assetUrl(source)" target="_blank" rel="noopener noreferrer" class="image-field-link"><ExternalLink :size="13" />查看大图</a>
      <button v-if="model" type="button" class="image-field-link" :disabled="busy" @click="removeImage">{{ fallback ? '恢复默认图片' : '移除图片' }}</button>
      <details class="image-field-url">
        <summary>使用图片链接</summary>
        <fieldset :disabled="busy"><EditorField v-model="model" label="图片网址" :placeholder="placeholder" /></fieldset>
      </details>
    </div>
    <EditorField v-else v-model="model" label="图片网址" :placeholder="placeholder" />
    <p v-if="notice" class="image-field-notice" :role="failed ? 'alert' : 'status'" :class="{ 'media-error': failed }">{{ notice }}</p>
  </section>
</template>

<style scoped>
.image-field-title { display: flex; align-items: center; gap: 7px; margin: 0; font-size: 13px; font-weight: 650; }
.image-field-title small { color: var(--muted); font-size: 11px; font-weight: 400; }
.image-field-settings { display: flex; flex-wrap: wrap; align-items: baseline; gap: 5px 12px; }
.image-field-link { display: inline-flex; align-items: center; gap: 4px; border: 0; padding: 0; color: var(--accent-text); background: transparent; font-size: 12px; text-decoration: underline; }
.image-field-url { flex: 1; min-width: min(100%, 105px); color: var(--muted); font-size: 12px; }
.image-field-url[open] { flex-basis: 100%; }
.image-field-url > summary { width: fit-content; cursor: pointer; }
.image-field-url > fieldset { min-width: 0; margin: 5px 0 0; padding: 0; border: 0; }
.image-field-notice { margin: 0; color: var(--muted); font-size: 12px; }
.image-field-notice.media-error { color: #a12320; }
</style>
