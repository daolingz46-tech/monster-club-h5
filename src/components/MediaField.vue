<script setup>
import { ref } from 'vue';
import { Upload } from '@lucide/vue';
import { api } from '../backend.js';
import EditorField from './EditorField.vue';

const props = defineProps({
  label: { type: String, required: true },
  placeholder: { type: String, default: '/media/图片 或 HTTPS 地址' },
  upload: { type: Boolean, default: false },
});
const model = defineModel({ type: String, required: true });
const fileInput = ref();
const busy = ref(false);
const notice = ref('');
const failed = ref(false);

async function uploadImage(event) {
  const file = event.target.files?.[0];
  event.target.value = '';
  if (!file || busy.value) return;
  busy.value = true;
  failed.value = false;
  notice.value = '';
  try {
    if (file.size > 12 * 1024 * 1024) throw new Error('请选择 12 MB 以内的图片。');
    const uploaded = await api('/admin/media', { method: 'POST', body: file });
    model.value = uploaded.url;
    notice.value = '已上传，发布后使用这张图。';
  } catch (error) {
    failed.value = true;
    notice.value = error.message;
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <div class="media-field">
    <EditorField v-model="model" :label="props.label" :placeholder="props.placeholder" />
    <div v-if="upload" class="media-field-actions">
      <input ref="fileInput" type="file" accept="image/png,image/jpeg,image/webp,image/gif" :aria-label="`${props.label}文件`" hidden @change="uploadImage" />
      <button type="button" class="button button-secondary small-button" :disabled="busy" @click="fileInput.click()"><Upload :size="15" /> {{ busy ? '上传中' : '上传图片' }}</button>
      <small v-if="notice" :role="failed ? 'alert' : 'status'" :class="{ 'media-error': failed }">{{ notice }}</small>
    </div>
  </div>
</template>
