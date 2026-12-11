<script setup>
import { computed } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { content } from '../content/store.js';
import EntryTopBar from '../components/EntryTopBar.vue';

const route = useRoute();
const router = useRouter();
const policy = computed(() => route.params.kind === 'privacy' ? content.value.entry.privacy : content.value.entry.agreement);

function back() {
  if (route.query.from === 'login') router.push({ name: 'login', query: { next: route.query.next } });
  else router.push({ name: 'entry', query: { next: route.query.next } });
}
</script>

<template>
  <div class="reference-entry-screen reference-policy-screen">
    <EntryTopBar :title="content.entry.policyTitle" @back="back" />
    <article class="reference-policy-content" :aria-label="policy.title">
      <p v-if="policy.body">{{ policy.body }}</p>
      <p v-else class="reference-policy-empty">当前内容由俱乐部配置。</p>
    </article>
  </div>
</template>
