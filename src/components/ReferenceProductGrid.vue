<script setup>
import { computed, ref, watch } from 'vue';
import { content } from '../content/store.js';
import EmptyState from './EmptyState.vue';
import ServiceCard from './ServiceCard.vue';

const props = defineProps({
  products: { type: Array, required: true },
  searching: Boolean,
  memberId: { type: String, default: '' },
});

const pageSize = 10;
const visibleCount = ref(pageSize);
const loadMore = ref();
const cards = computed(() => props.products.slice(0, visibleCount.value));
const categoryMap = computed(() => new Map(content.value.categories.map(category => [category.id, category])));

watch(() => props.products, () => { visibleCount.value = pageSize; });
watch(loadMore, (button, _, cleanup) => {
  if (!button || !('IntersectionObserver' in window)) return;
  const observer = new IntersectionObserver(entries => {
    if (entries.some(entry => entry.isIntersecting)) advance();
  }, { rootMargin: '0px 0px 56px 0px' });
  observer.observe(button);
  cleanup(() => observer.disconnect());
});

function advance() {
  visibleCount.value = Math.min(visibleCount.value + pageSize, props.products.length);
}
</script>

<template>
  <div class="reference-products">
    <div v-if="cards.length" class="reference-product-grid" :data-columns="content.home.goodsColumns" :style="{ '--product-columns': content.home.goodsColumns }">
      <ServiceCard v-for="product in cards" :key="product.id" :service="product" :category="categoryMap.get(product.categoryId)" :member-id="memberId" reference />
    </div>
    <EmptyState v-else :title="searching ? '未找到符合条件的商品' : '暂无商品'" />
    <button v-if="visibleCount < products.length" ref="loadMore" class="reference-load-more" type="button" @click="advance">加载更多</button>
  </div>
</template>
