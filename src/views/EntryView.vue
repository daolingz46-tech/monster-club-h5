<script setup>
import { onUnmounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { Crosshair } from '@lucide/vue';
import { content } from '../content/store.js';
import { acceptEntry } from '../content/entry.js';
import { assetUrl } from '../shop.js';
import EntryTopBar from '../components/EntryTopBar.vue';

const route = useRoute();
const router = useRouter();
const agreed = ref(false);
const checked = ref([]);
const feedback = ref('');
let toastTimer;

watch(() => JSON.stringify(content.value.entry.checks), () => { checked.value = []; });

function enter() {
  if (!agreed.value || checked.value.length !== content.value.entry.checks.length) {
    feedback.value = '请先勾选全部确认项，并阅读同意用户协议和隐私保护政策';
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { feedback.value = ''; }, 2300);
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
        <button type="submit" class="reference-entry-button">{{ content.entry.buttonLabel }}</button>
      </form>
      <p v-if="content.entry.footer" class="reference-entry-footer">{{ content.entry.footer }}</p>
    </main>
    <div v-if="feedback" class="reference-entry-toast" role="status">{{ feedback }}</div>
  </div>
</template>
