import { shallowRef, ref } from 'vue';
import defaultsUrl from './site.json?url';
import { validateContent } from './schema.js';
import { backendEnabled } from '../backend.js';

const storageKey = 'club-storefront.preview.v1';
let publishedContent;
let publishedTag;
let activeRequest;
let queuedRefresh;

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

export async function loadProjectContent(showEntry) {
  if (backendEnabled) {
    const snapshot = document.getElementById('club-startup');
    const startup = snapshot && JSON.parse(snapshot.textContent);
    const url = startup ? '/api/site-config?release=' + startup.release : '/api/site-config';
    const loading = requestContent(url);
    if (startup?.preview && showEntry(startup.preview)) {
      content.value = startup.preview;
      // The entry form stays usable during a slow download. Navigation retries on failure.
      loading.catch(() => {});
    } else {
      await loading;
    }
    return;
  }
  const response = await fetch(defaultsUrl, { headers: { Accept: 'application/json' } });
  if (!response.ok) throw new Error('店铺的默认配置暂时无法读取。');
  publishedContent = validateContent(await response.json());
  if (!hasLocalPreview.value) content.value = publishedContent;
}

async function fetchPublishedContent(url) {
  const initial = !publishedTag;
  const options = initial ? {} : { headers: { 'If-None-Match': publishedTag }, cache: 'no-store' };
  const response = await fetch(url, { ...options, signal: AbortSignal.timeout(initial ? 16_000 : 8000) });
  if (response.status === 304) return;
  if (!response.ok) throw new Error('店铺内容暂时无法读取。');
  publishedContent = validateContent(await response.json());
  publishedTag = response.headers.get('etag')?.replace(/^W\//, '');
  hasRemoteContent.value = true;
  content.value = publishedContent;
}

async function readContent(url) {
  if (url) {
    try {
      return await fetchPublishedContent(url);
    } catch (error) {
      if (navigator.onLine === false || error.name === 'TimeoutError') throw error;
    }
  }
  return fetchPublishedContent('/api/site-config');
}

function requestContent(url) {
  activeRequest = readContent(url).finally(() => { activeRequest = undefined; });
  return activeRequest;
}

export function ensurePublishedContent() {
  if (!backendEnabled || publishedContent) return Promise.resolve();
  return activeRequest ?? requestContent();
}

export function refreshPublishedContent() {
  if (!backendEnabled) return Promise.resolve();
  if (queuedRefresh) return queuedRefresh;
  if (!activeRequest) return requestContent();
  // One follow-up is enough for all releases arriving during the same download.
  const next = () => {
    queuedRefresh = undefined;
    return requestContent();
  };
  queuedRefresh = activeRequest.then(next, next);
  return queuedRefresh;
}

function watchReleases(receive) {
  const transport = document.querySelector('meta[name="club-live-updates"]')?.content;
  if (transport === 'websocket' && typeof WebSocket === 'function') {
    const url = new URL('/api/site-events', window.location.href);
    url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
    let socket;
    let retry;
    let stopped = false;
    const connect = () => {
      socket = new WebSocket(url);
      socket.addEventListener('message', event => { if (event.data !== 'pong') receive(event.data); });
      socket.addEventListener('close', () => { if (!stopped) retry = setTimeout(connect, 3000); });
    };
    connect();
    const heartbeat = setInterval(() => { if (socket.readyState === WebSocket.OPEN) socket.send('ping'); }, 25_000);
    return {
      connected: () => socket.readyState === WebSocket.OPEN,
      close() {
        stopped = true;
        clearInterval(heartbeat);
        clearTimeout(retry);
        socket.close();
      },
    };
  }
  if (transport !== 'websocket' && typeof EventSource === 'function') {
    const source = new EventSource('/api/site-events');
    source.addEventListener('release', event => receive(event.data));
    return { connected: () => source.readyState === EventSource.OPEN, close: () => source.close() };
  }
  return { connected: () => false, close() {} };
}

export function watchPublishedContent() {
  let needsRefresh = false;
  const refresh = () => {
    refreshPublishedContent().then(() => { needsRefresh = false; }, () => { needsRefresh = true; });
  };
  const refreshVisible = () => { if (document.visibilityState === 'visible') refresh(); };
  const source = watchReleases(async tag => {
    if (!publishedContent && activeRequest) await activeRequest.catch(() => {});
    if (tag !== publishedTag) refresh();
  });
  document.addEventListener('visibilitychange', refreshVisible);
  window.addEventListener('online', refreshVisible);
  const timer = setInterval(() => {
    if (!activeRequest && (needsRefresh || !source.connected() || !publishedContent)) refreshVisible();
  }, 5000);

  return () => {
    source.close();
    document.removeEventListener('visibilitychange', refreshVisible);
    window.removeEventListener('online', refreshVisible);
    clearInterval(timer);
  };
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
