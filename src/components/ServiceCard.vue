<script setup>
import { ArrowUpRight } from '@lucide/vue';
import { formatPrice, startingPrice } from '../shop.js';
import ServiceArtwork from './ServiceArtwork.vue';

defineProps({
  service: { type: Object, required: true },
  category: { type: Object, default: undefined },
  reference: { type: Boolean, default: false },
  memberId: { type: String, default: '' },
});
</script>

<template>
  <RouterLink :to="{ name: 'service', params: { id: service.id }, query: memberId ? { member: memberId } : {} }" class="service-card" :class="{ 'reference-product-card': reference }">
    <ServiceArtwork :service="service" :category="category" />
    <div class="service-card-body">
      <p v-if="category && !reference" class="service-category">{{ category.title }}</p>
      <h3>{{ service.title }}</h3>
      <p v-if="service.summary" class="service-summary">{{ service.summary }}</p>
      <div class="service-card-footer">
        <span class="price"><small>{{ reference ? '￥' : '¥' }}</small>{{ reference ? startingPrice(service) / 100 : formatPrice(startingPrice(service)) }}<span v-if="!reference && service.plans.length > 1" class="price-unit"> 起</span></span>
        <del v-if="reference && service.originPriceCents" class="reference-list-price">{{ (service.originPriceCents / 100).toFixed(2) }}</del>
        <span v-if="reference && service.salesText" class="reference-sales">{{ service.salesText }}</span>
        <span v-if="!reference" class="service-card-arrow" aria-hidden="true"><ArrowUpRight :size="18" /></span>
      </div>
    </div>
  </RouterLink>
</template>
