<script setup>
import { computed, ref } from 'vue';
import { content } from '../content/store.js';
import { assetUrl } from '../shop.js';
import EmptyState from '../components/EmptyState.vue';

const sheet = ref();
const selected = ref(null);
const groups = computed(() => {
  const result = new Map();
  for (const member of content.value.members) {
    const title = member.group || member.role;
    if (!result.has(title)) result.set(title, []);
    result.get(title).push(member);
  }
  return [...result.entries()];
});

function open(member) {
  selected.value = member;
  sheet.value.showModal();
}
</script>

<template>
  <div class="reference-home reference-member-page">
    <h1 class="sr-only">打手</h1>
    <section v-for="[title, members] in groups" :key="title" class="reference-member-group">
      <h2>{{ title }}</h2>
      <div class="reference-member-shelf">
        <button v-for="member in members" :key="member.id" type="button" class="reference-member-tile" @click="open(member)">
          <img v-if="member.image" :src="assetUrl(member.image)" alt="" loading="lazy" />
          <span v-else class="reference-member-placeholder" aria-hidden="true">{{ member.name.slice(0, 2) }}</span>
          <strong>{{ member.name }}</strong>
        </button>
      </div>
    </section>
    <EmptyState v-if="!groups.length" title="暂无打手" />
    <dialog ref="sheet" class="reference-notice-dialog" aria-label="打手资料" @click.self="sheet.close()">
      <section v-if="selected">
        <h2>{{ selected.name }}</h2>
        <p>{{ selected.bio || selected.role }}</p>
        <RouterLink :to="{ name: 'home' }" class="button button-primary" @click="sheet.close()">查看商品</RouterLink>
        <button type="button" class="button button-quiet" @click="sheet.close()">关闭</button>
      </section>
    </dialog>
  </div>
</template>
