<script setup>
import { computed, ref } from 'vue';
import { content } from '../content/store.js';
import { artworkIcons, previewAssetUrl } from '../shop.js';
import { salesCount } from '../useCatalog.js';
import EmptyState from '../components/EmptyState.vue';

const rank = ref(false);
const services = computed(() => content.value.services.filter(service => service.enabled));
const groups = computed(() => content.value.categories.map(category => ({
  ...category,
  products: services.value.filter(service => service.categoryId === category.id),
})).filter(group => group.products.length));
const ranked = computed(() => [...services.value].sort((first, second) => salesCount(second) - salesCount(first)).slice(0, 20));
</script>

<template>
  <div class="reference-home reference-category-page">
    <header class="reference-category-title"><h1>全部游戏</h1></header>
    <div class="reference-category-tabs" role="group" aria-label="分类列表模式">
      <button type="button" :aria-pressed="!rank" @click="rank = false">综合</button>
      <button type="button" :aria-pressed="rank" @click="rank = true">排行榜</button>
    </div>
    <div v-if="!rank" class="reference-category-content">
      <section v-for="category in groups" :key="category.id" class="reference-category-panel">
        <h2>{{ category.title }}</h2>
        <div class="reference-category-grid">
          <RouterLink v-for="item in category.products" :key="item.id" :to="{ name: 'service', params: { id: item.id } }">
            <span v-if="item.image"><img :src="previewAssetUrl(item.image)" alt="" loading="lazy" decoding="async" /></span>
            <span v-else><component :is="artworkIcons[category.icon]" :size="22" /></span>
            <strong :title="item.title">{{ item.title }}</strong>
          </RouterLink>
        </div>
      </section>
      <EmptyState v-if="!groups.length" title="暂无商品" />
    </div>
    <div v-else class="reference-rank-list">
      <RouterLink v-for="service in ranked" :key="service.id" :to="{ name: 'service', params: { id: service.id } }" class="reference-rank-card">
        <img v-if="service.image" :src="previewAssetUrl(service.image)" alt="" loading="lazy" decoding="async" /><span><strong>{{ service.title }}</strong><small>{{ service.salesText }}</small></span><span class="reference-rank-action">立即下单</span>
      </RouterLink>
    </div>
  </div>
</template>
