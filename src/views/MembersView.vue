<script setup>
import { computed, ref } from 'vue';
import { ArrowUpRight, UsersRound } from '@lucide/vue';
import { content } from '../content/store.js';
import { assetUrl } from '../shop.js';
import EmptyState from '../components/EmptyState.vue';
import ReferenceMembersView from './ReferenceMembersView.vue';

const filter = ref('');
const categoryMap = computed(() => new Map(content.value.categories.map(category => [category.id, category.title])));
const visibleMembers = computed(() => content.value.members.filter(member => !categoryMap.value.has(filter.value) || member.categoryIds.includes(filter.value)));
</script>

<template>
  <ReferenceMembersView v-if="content.theme.style === 'reference'" />
  <div v-else class="page-stack">
    <header class="page-heading"><h1>找队友</h1><p>按玩法和擅长方向，找到合拍的队友。</p></header>
    <div class="filter-chips" aria-label="队友擅长方向">
      <button class="filter-chip" type="button" :aria-pressed="!categoryMap.has(filter)" @click="filter = ''">全部队友</button>
      <button v-for="category in content.categories" :key="category.id" class="filter-chip" type="button" :aria-pressed="filter === category.id" @click="filter = category.id">{{ category.title }}</button>
    </div>
    <div v-if="visibleMembers.length" class="member-grid">
      <article v-for="member in visibleMembers" :key="member.id" class="member-card">
        <div class="member-top">
          <span class="member-avatar">
            <img v-if="member.image" :src="assetUrl(member.image)" alt="" loading="lazy" />
            <span v-else>{{ member.name.slice(0, 2) }}</span>
          </span>
          <div><h2>{{ member.name }}</h2><p>{{ member.role }}</p></div>
          <span class="status-tag" :class="{ active: member.available }">{{ member.available ? '可预约' : '暂不可约' }}</span>
        </div>
        <p v-if="member.bio" class="member-bio">{{ member.bio }}</p>
        <div v-if="member.categoryIds.length" class="member-tags">
          <RouterLink v-for="categoryId in new Set(member.categoryIds)" :key="categoryId" :to="{ name: 'services', query: { category: categoryId } }">{{ categoryMap.get(categoryId) }} <ArrowUpRight :size="13" /></RouterLink>
        </div>
      </article>
    </div>
    <EmptyState v-else title="这里暂时没有队友">
      <button class="button button-secondary" type="button" @click="filter = ''"><UsersRound :size="16" /> 查看全部队友</button>
    </EmptyState>
  </div>
</template>
