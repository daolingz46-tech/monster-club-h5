<script setup>
import { computed, inject, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import { ArrowLeft, ArrowRight, Clock3, Headset } from '@lucide/vue';
import { content } from '../content/store.js';
import { formatPrice } from '../shop.js';
import ServiceArtwork from '../components/ServiceArtwork.vue';
import EmptyState from '../components/EmptyState.vue';
import ReferenceServiceView from './ReferenceServiceView.vue';

const route = useRoute();
const openSupport = inject('openSupport');
const selectedPlan = ref('');
const service = computed(() => content.value.services.find(item => item.enabled && item.id === route.params.id));
const category = computed(() => content.value.categories.find(item => item.id === service.value?.categoryId));
const plan = computed(() => service.value?.plans.find(item => item.id === selectedPlan.value) ?? service.value?.plans[0]);
const checkout = computed(() => ({ name: 'checkout', params: { id: service.value.id }, query: { plan: plan.value.id } }));

watch(() => [route.params.id, route.query.plan], ([, id]) => { selectedPlan.value = typeof id === 'string' ? id : ''; }, { immediate: true });
</script>

<template>
  <ReferenceServiceView v-if="content.theme.style === 'reference'" :service="service" />
  <div v-else class="page-stack service-detail">
    <RouterLink :to="{ name: 'services' }" class="back-link"><ArrowLeft :size="17" /> 服务目录</RouterLink>

    <div v-if="service && plan" class="detail-grid">
      <article class="detail-intro">
        <div class="detail-art"><ServiceArtwork :service="service" :category="category" eager /></div>
        <header class="page-heading">
          <p v-if="category" class="service-category">{{ category.title }}</p>
          <h1>{{ service.title }}</h1>
          <p v-if="service.summary">{{ service.summary }}</p>
        </header>
        <section v-if="service.description" class="reading-panel">
          <h2>服务说明</h2>
          <p class="long-text">{{ service.description }}</p>
        </section>
      </article>

      <section class="booking-panel" aria-labelledby="plan-heading">
        <h2 id="plan-heading">选择方案</h2>
        <fieldset class="choice-list">
          <legend class="sr-only">服务方案</legend>
          <label v-for="option in service.plans" :key="option.id" class="choice-card" :class="{ selected: plan.id === option.id }">
            <input type="radio" name="service-plan" :value="option.id" :checked="plan.id === option.id" @change="selectedPlan = option.id" />
            <span class="choice-copy"><strong>{{ option.name }}</strong><span v-if="option.duration"><Clock3 :size="14" />{{ option.duration }}</span><span v-if="option.description">{{ option.description }}</span></span>
            <span class="price"><small>¥</small>{{ formatPrice(option.priceCents) }}</span>
          </label>
        </fieldset>
        <div class="booking-actions">
          <button type="button" class="button button-secondary" @click="openSupport"><Headset :size="17" /> 咨询</button>
          <RouterLink :to="checkout" class="button button-primary">开始预订 <ArrowRight :size="17" /></RouterLink>
        </div>
      </section>
    </div>
    <EmptyState v-else title="服务已移除或不存在"><RouterLink :to="{ name: 'services' }" class="button button-primary">查看当前服务</RouterLink></EmptyState>
  </div>
</template>
