import { shallowRef, ref } from 'vue';
import defaultsUrl from './site.json?url';
import { validateContent } from './schema.js';
import { api, backendEnabled } from '../backend.js';

const storageKey = 'club-storefront.preview.v1';
let publishedContent;

function readPreview() {
  try {
    const saved = localStorage.getItem(storageKey);
    return saved ? validateContent(JSON.parse(saved)) : null;
  } catch {
    return null;
  }
}

const savedPreview = backendEnabled ? null : readPreview();
export const content = shallowRef(savedPreview);
export const hasLocalPreview = ref(Boolean(savedPreview));
export const hasRemoteContent = ref(false);

export async function loadProjectContent() {
  if (backendEnabled) {
    await refreshPublishedContent();
    return;
  }
  const response = await fetch(defaultsUrl, { headers: { Accept: 'application/json' } });
  if (!response.ok) throw new Error('店铺的默认配置暂时无法读取。');
  publishedContent = validateContent(await response.json());
  if (!hasLocalPreview.value) content.value = publishedContent;
}

export async function refreshPublishedContent() {
  if (!backendEnabled) return;
  publishedContent = validateContent(await api('/site-config'));
  hasRemoteContent.value = true;
  content.value = publishedContent;
}

export function copyContent(config = content.value) {
  return JSON.parse(JSON.stringify(config));
}

export function savePreview(config) {
  const next = validateContent(copyContent(config));
  localStorage.setItem(storageKey, JSON.stringify(next));
  hasLocalPreview.value = true;
  content.value = next;
}

export function clearPreview() {
  localStorage.removeItem(storageKey);
  hasLocalPreview.value = false;
  content.value = publishedContent;
}

export async function loadRemoteContent() {
  if (backendEnabled) return;
  const url = import.meta.env.VITE_SITE_CONTENT_URL;
  if (!url) return;

  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(6000), headers: { Accept: 'application/json' } });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    publishedContent = validateContent(await response.json());
    hasRemoteContent.value = true;
    if (!hasLocalPreview.value) content.value = publishedContent;
  } catch (error) {
    console.warn('店铺配置加载失败，已继续使用当前配置。', error instanceof Error ? error.message : '未知错误');
  }
}

window.addEventListener('storage', event => {
  if (backendEnabled) return;
  if (event.key !== storageKey && event.key !== null) return;
  const preview = readPreview();
  hasLocalPreview.value = Boolean(preview);
  content.value = preview ?? publishedContent;
});
