<script setup>
import { onUnmounted, ref, watch } from 'vue';
import { onBeforeRouteLeave, useRoute, useRouter } from 'vue-router';
import { Crosshair } from '@lucide/vue';
import { content, ensurePublishedContent, hasRemoteContent } from '../content/store.js';
import { backendEnabled } from '../backend.js';
import { acceptEntry, entrySignature } from '../content/entry.js';
import { assetUrl, compactAssetUrl, storefrontChannel } from '../shop.js';
import EntryTopBar from '../components/EntryTopBar.vue';

const route = useRoute();
const router = useRouter();
const agreed = ref(false);
const checked = ref([]);
const feedback = ref('');
const loading = ref(false);
const loadingPolicy = ref(false);
let toastTimer;

watch(() => entrySignature(content.value), () => {
  checked.value = [];
  agreed.value = false;
});

watch(() => content.value.home, home => {
  const network = navigator.connection;
  if (!home || route.query.next || network?.saveData || /2g/.test(network?.effectiveType)) return;
  if (content.value.theme.style !== 'reference' || !matchMedia('(max-width: 680px)').matches) return;
  const hero = home.slides.find(slide => slide.showOn.includes(storefrontChannel));
  for (const block of home.sections) {
    if (!block.visible || !['hero', 'banner'].includes(block.id)) continue;
    const path = block.id === 'hero' ? hero?.image : home.bannerImage;
    const url = path && compactAssetUrl(path);
    if (url) {
      const image = new Image();
      image.fetchPriority = 'low';
      image.src = url;
    }
  }
}, { immediate: true });

function showFeedback(message) {
  feedback.value = message;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { feedback.value = ''; }, 3000);
}

onBeforeRouteLeave(async to => {
  if (to.name !== 'policy' || !backendEnabled || hasRemoteContent.value) return true;
  loadingPolicy.value = true;
  try {
    await ensurePublishedContent();
    return true;
  } catch {
    showFeedback('协议加载失败，请再点一次协议链接。');
    return false;
  } finally {
    loadingPolicy.value = false;
  }
});

async function enter() {
  if (loading.value || loadingPolicy.value) return;
  if (!agreed.value || checked.value.length !== content.value.entry.checks.length) {
    showFeedback('请先勾选全部确认项，并阅读同意用户协议和隐私保护政策');
    return;
  }
  const signature = entrySignature(content.value);
  loading.value = true;
  try {
    await ensurePublishedContent();
  } catch {
    showFeedback('店铺连接中断，请再点一次确认进入。');
    return;
  } finally {
    loading.value = false;
  }
  if (route.name !== 'entry') return;
  if (signature !== entrySignature(content.value)) {
    showFeedback('进站说明已更新，请重新确认。');
    return;
  }
  acceptEntry(content.value);
  const desired = route.query.next;
  const next = typeof desired === 'string' && /^\/(?![\/\\])/.test(desired) ? desired : '/';
  router.replace(next);
}

onUnmounted(() => clearTimeout(toastTimer));
</script>

<template>
  <div class="reference-entry-screen">
    <EntryTopBar :title="content.entry.navTitle" @back="router.back()" />
    <section class="reference-entry-brand" aria-label="俱乐部">
      <span class="reference-entry-logo"><img v-if="content.club.logo" :src="assetUrl(content.club.logo)" alt="" /><Crosshair v-else :size="34" /></span>
      <p>{{ content.club.name }}</p>
    </section>
    <main class="reference-entry-main">
      <form class="reference-entry-card" @submit.prevent="enter">
        <h1><span class="reference-entry-warning" aria-hidden="true">!</span>{{ content.entry.title }}</h1>
        <p class="reference-entry-tip">{{ content.entry.message }}</p>
        <fieldset v-if="content.entry.checks.length" class="reference-entry-items" aria-label="进站确认项">
          <label v-for="(item, index) in content.entry.checks" :key="index">
            <input v-model="checked" type="checkbox" :value="index" class="reference-entry-check" />
            <span><strong>{{ item.title }}</strong><small v-if="item.desc">{{ item.desc }}</small></span>
          </label>
        </fieldset>
        <div class="reference-entry-consent">
          <label><input v-model="agreed" type="checkbox" class="reference-entry-check" /><span>{{ content.entry.consentLabel }}</span></label>
          <RouterLink :to="{ name: 'policy', params: { kind: 'agreement' }, query: { next: route.query.next } }">{{ content.entry.agreement.title }}</RouterLink>
          <span>和</span>
          <RouterLink :to="{ name: 'policy', params: { kind: 'privacy' }, query: { next: route.query.next } }">{{ content.entry.privacy.title }}</RouterLink>
        </div>
        <button type="submit" class="reference-entry-button" :disabled="loading || loadingPolicy">{{ loading ? '正在加载商品…' : content.entry.buttonLabel }}</button>
      </form>
      <p v-if="content.entry.footer" class="reference-entry-footer">{{ content.entry.footer }}</p>
    </main>
    <div v-if="feedback || loadingPolicy" class="reference-entry-toast" role="status">{{ loadingPolicy ? '正在打开协议…' : feedback }}</div>
  </div>
</template>
