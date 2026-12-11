<script setup>
import { computed, nextTick, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { Search, SlidersHorizontal, X } from '@lucide/vue';
import { content } from '../content/store.js';
import { startingPrice } from '../shop.js';
import ServiceCard from '../components/ServiceCard.vue';
import EmptyState from '../components/EmptyState.vue';
import ReferenceCategoryView from './ReferenceCategoryView.vue';

const route = useRoute();
const router = useRouter();
const searchInput = ref();
const keyword = ref('');
const sortOptions = { recommended: '推荐排序', asc: '价格从低到高', desc: '价格从高到低' };
const categoryMap = computed(() => new Map(content.value.categories.map(category => [category.id, category])));
const categoryId = computed(() => categoryMap.value.has(route.query.category) ? route.query.category : '');
const sort = computed(() => typeof route.query.sort === 'string' && Object.hasOwn(sortOptions, route.query.sort) ? route.query.sort : 'recommended');

const visibleServices = computed(() => {
  const query = keyword.value.trim().toLocaleLowerCase();
  const results = content.value.services.filter(service => {
    if (!service.enabled) return false;
    const category = categoryMap.value.get(service.categoryId);
    const index = [service.title, service.summary, category?.title].join(' ').toLocaleLowerCase();
    return (!categoryId.value || service.categoryId === categoryId.value) && (!query || index.includes(query));
  });
  if (sort.value === 'asc') return results.sort((first, second) => startingPrice(first) - startingPrice(second));
  if (sort.value === 'desc') return results.sort((first, second) => startingPrice(second) - startingPrice(first));
  return results;
});

watch(() => route.query.q, value => { keyword.value = typeof value === 'string' ? value : ''; }, { immediate: true });

onMounted(async () => {
  if (route.query.focus !== 'search') return;
  await nextTick();
  searchInput.value?.focus();
});

function updateFilters(category = categoryId.value, order = sort.value) {
  const q = keyword.value.trim();
  router.replace({ name: 'services', query: { category: category || undefined, sort: order === 'recommended' ? undefined : order, q: q || undefined } });
}

function resetFilters() {
  keyword.value = '';
  updateFilters('', 'recommended');
}
</script>

<template>
  <ReferenceCategoryView v-if="content.theme.style === 'reference'" />
  <div v-else class="page-stack">
    <header class="page-heading"><h1>服务目录</h1></header>

    <div class="catalog-controls">
      <form class="search-field" role="search" @submit.prevent="updateFilters()">
        <label class="sr-only" for="service-search">搜索服务或玩法</label>
        <Search :size="19" />
        <input id="service-search" ref="searchInput" v-model="keyword" type="search" placeholder="搜索服务或玩法" maxlength="100" />
        <button v-if="keyword" type="button" class="icon-button" aria-label="清除搜索" @click="keyword = ''; updateFilters()"><X :size="18" /></button>
      </form>
      <label class="sort-field" aria-label="服务排序">
        <SlidersHorizontal :size="16" />
        <select :value="sort" @change="updateFilters(categoryId, $event.target.value)">
          <option v-for="(label, key) in sortOptions" :key="key" :value="key">{{ label }}</option>
        </select>
      </label>
    </div>

    <div class="filter-chips" aria-label="服务分类">
      <button class="filter-chip" type="button" :aria-pressed="!categoryId" @click="updateFilters('')">全部服务</button>
      <button v-for="category in content.categories" :key="category.id" class="filter-chip" type="button" :aria-pressed="categoryId === category.id" @click="updateFilters(category.id)">{{ category.title }}</button>
    </div>

    <p class="result-count" role="status">{{ visibleServices.length }} 项服务</p>
    <div v-if="visibleServices.length" class="services-grid">
      <ServiceCard v-for="service in visibleServices" :key="service.id" :service="service" :category="categoryMap.get(service.categoryId)" />
    </div>
    <EmptyState v-else title="没有找到服务" description="试试更短的关键词，或切换服务分类。">
      <button class="button button-secondary" type="button" @click="resetFilters">清除筛选</button>
    </EmptyState>
  </div>
</template>
