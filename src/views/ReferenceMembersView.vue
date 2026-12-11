<script setup>
import { computed } from 'vue';
import { content } from '../content/store.js';
import { assetUrl } from '../shop.js';
import EmptyState from '../components/EmptyState.vue';

const groups = computed(() => {
  const result = new Map();
  for (const member of content.value.members) {
    const title = member.group || member.role;
    if (!result.has(title)) result.set(title, []);
    result.get(title).push(member);
  }
  return [...result.entries()];
});
</script>

<template>
  <div class="reference-home reference-member-page">
    <h1 class="sr-only">打手</h1>
    <section v-for="[title, members] in groups" :key="title" class="reference-member-group">
      <h2>{{ title }}</h2>
      <div class="reference-member-shelf">
        <RouterLink v-for="member in members" :key="member.id" :to="{ name: 'member', params: { id: member.id } }" class="reference-member-tile">
          <img v-if="member.image" :src="assetUrl(member.image)" alt="" loading="lazy" />
          <span v-else class="reference-member-placeholder" aria-hidden="true">{{ member.name.slice(0, 2) }}</span>
          <strong>{{ member.name }}</strong>
        </RouterLink>
      </div>
    </section>
    <EmptyState v-if="!groups.length" title="暂无打手" />
  </div>
</template>
