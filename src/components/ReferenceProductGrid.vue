<script setup>
import { computed, ref, watch } from 'vue';
import { content } from '../content/store.js';
import EmptyState from './EmptyState.vue';
import ServiceCard from './ServiceCard.vue';

const props = defineProps({
  products: { type: Array, required: true },
});

const visibleCount = ref(10);
const cards = computed(() => props.products.slice(0, visibleCount.value));
const categoryMap = computed(() => new Map(content.value.categories.map(category => [category.id, category])));
watch(() => props.products, () => { visibleCount.value = 10; });
</script>

<template>
  <div class="reference-products">
    <div v-if="cards.length" class="reference-product-grid" :data-columns="content.home.goodsColumns" :style="{ '--product-columns': content.home.goodsColumns }">
      <ServiceCard v-for="product in cards" :key="product.id" :service="product" :category="categoryMap.get(product.categoryId)" reference />
    </div>
    <EmptyState v-else title="暂无商品" />
    <button v-if="visibleCount < products.length" class="reference-load-more" type="button" @click="visibleCount += 10">加载更多</button>
  </div>
</template>
