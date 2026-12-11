<script setup>
import { computed, ref, watch } from 'vue';
import { Image, ImagePlus, LoaderCircle } from '@lucide/vue';

const imageTypes = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];
const allowedExtensions = /\.(png|jpe?g|webp|gif)$/i;
const props = defineProps({
  label: { type: String, required: true },
  fileLabel: { type: String, required: true },
  src: { type: String, default: '' },
  maxMegabytes: { type: Number, required: true },
  canUpload: Boolean,
  busy: Boolean,
  uploading: Boolean,
});
const emit = defineEmits(['select']);
const input = ref();
const dragDepth = ref(0);
const validation = ref('');
const broken = ref(false);
const isDisabled = computed(() => !props.canUpload || props.busy || props.uploading);
const fileTitle = computed(() => props.src ? `更换${props.label}` : `上传${props.label}`);

watch(() => props.src, () => { broken.value = false; });
watch(isDisabled, () => { dragDepth.value = 0; });

function fileDrag(event) {
  return [...(event.dataTransfer?.types ?? [])].includes('Files');
}

function enter(event) {
  if (!fileDrag(event)) return;
  event.preventDefault();
  if (!isDisabled.value) dragDepth.value++;
}

function over(event) {
  if (!fileDrag(event)) return;
  event.preventDefault();
  event.dataTransfer.dropEffect = isDisabled.value ? 'none' : 'copy';
}

function leave() {
  dragDepth.value = Math.max(0, dragDepth.value - 1);
}

function drop(event) {
  if (!fileDrag(event) && !dragDepth.value) return;
  event.preventDefault();
  dragDepth.value = 0;
  submit(event.dataTransfer?.files);
}

function choose(event) {
  const files = [...(event.target.files ?? [])];
  event.target.value = '';
  submit(files);
}

function submit(files) {
  if (isDisabled.value || !files?.length) return;
  validation.value = '';
  if (files.length !== 1) { validation.value = '请一次添加一张图片。'; return; }
  const file = files[0];
  if (!file.size) { validation.value = '这张图片是空文件，请换一张。'; return; }
  if (file.size > props.maxMegabytes * 1024 * 1024) {
    validation.value = `请选择 ${props.maxMegabytes} MB 以内的图片。`;
    return;
  }
  if (!imageTypes.includes(file.type) && ((file.type && file.type !== 'application/octet-stream') || !allowedExtensions.test(file.name))) {
    validation.value = '请选择 PNG、JPEG、WebP 或 GIF 图片。';
    return;
  }
  emit('select', file);
}
</script>

<template>
  <div class="image-drop-zone" :data-dragging="dragDepth > 0" :aria-busy="uploading" @dragenter="enter" @dragover="over" @dragleave="leave" @drop="drop">
    <input v-if="canUpload" ref="input" type="file" :accept="imageTypes.join(',')" :aria-label="fileLabel" :disabled="isDisabled" hidden @change="choose" />
    <button v-if="canUpload" class="image-drop-target" type="button" :disabled="isDisabled" :aria-label="fileTitle" @click="input?.click()">
      <span class="image-drop-preview">
        <img v-if="src && !broken" :key="src" :src="src" alt="" loading="lazy" draggable="false" @error="broken = true" />
        <Image v-else :size="24" aria-hidden="true" />
      </span>
      <span class="image-drop-copy">
        <strong><LoaderCircle v-if="uploading" class="image-drop-spinner" :size="16" aria-hidden="true" /><ImagePlus v-else :size="16" aria-hidden="true" />{{ uploading ? '正在上传图片…' : fileTitle }}</strong>
        <small v-if="broken">预览加载失败，可以换一张</small>
        <small v-else-if="!uploading">把图片拖到这里，或点击选图</small>
        <small v-if="!uploading">PNG、JPEG、WebP、GIF · 最大 {{ maxMegabytes }} MB</small>
      </span>
    </button>
    <div v-else class="image-drop-target image-drop-readonly">
      <span class="image-drop-preview">
        <img v-if="src && !broken" :key="src" :src="src" :alt="label" loading="lazy" draggable="false" @error="broken = true" />
        <Image v-else :size="24" aria-hidden="true" />
      </span>
      <small v-if="broken">预览加载失败</small>
      <small v-else-if="!src">还没有图片</small>
    </div>
    <p v-if="validation" class="feedback error" role="alert">{{ validation }}</p>
  </div>
</template>

<style scoped>
.image-drop-zone { width: 100%; min-width: 0; }
.image-drop-target { width: 100%; min-width: 0; display: grid; grid-template-columns: minmax(56px, 96px) minmax(0, 1fr); align-items: center; gap: 10px; padding: 9px; color: var(--text); background: var(--surface); border: 1px dashed var(--muted); border-radius: 8px; text-align: left; cursor: pointer; }
.image-drop-target:focus-visible { outline: 2px solid var(--accent-text); outline-offset: 2px; }
.image-drop-target:disabled { cursor: wait; }
.image-drop-zone[data-dragging="true"] > .image-drop-target, button.image-drop-target:hover:enabled { border-color: var(--accent-text); background: var(--surface-raised); }
.image-drop-zone[data-dragging="true"] > .image-drop-target { box-shadow: inset 0 0 0 2px var(--accent-text); }
.image-drop-preview { display: grid; min-height: 58px; place-items: center; aspect-ratio: 4 / 3; overflow: hidden; color: var(--muted); background: var(--surface-raised); border: 1px solid var(--line); border-radius: 5px; }
.image-drop-preview > img { max-width: 100%; width: 100%; height: 100%; max-height: 100%; object-fit: contain; }
.image-drop-copy { display: grid; gap: 1px; min-width: 0; overflow-wrap: anywhere; }
.image-drop-copy > strong { display: flex; align-items: center; gap: 6px; font-size: 14px; font-weight: 650; }
.image-drop-copy > strong svg { flex-shrink: 0; }
.image-drop-copy > small, .image-drop-readonly > small { color: var(--muted); font-size: 12px; }
.image-drop-readonly { border-style: solid; border-color: var(--line); cursor: default; }
.image-drop-spinner { animation: spin .8s linear infinite; }
.image-drop-zone > .feedback { margin: 5px 0 0; }
@keyframes spin { to { rotate: 360deg; } }
@media (prefers-reduced-motion: reduce) { .image-drop-spinner { animation: none; } }
</style>
