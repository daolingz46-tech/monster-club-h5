<script setup>
import { computed, inject, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { Headset, Share2, X } from '@lucide/vue';
import { assetUrl, startingPrice } from '../shop.js';
import EntryTopBar from '../components/EntryTopBar.vue';
import EmptyState from '../components/EmptyState.vue';

const props = defineProps({ service: { type: Object, default: undefined } });
const route = useRoute();
const router = useRouter();
const openSupport = inject('openSupport');
const specSheet = ref();
const shareSheet = ref();
const activeSpec = ref('');
const shareLink = ref('');
const service = computed(() => props.service);
const plan = computed(() => service.value?.plans.find(item => item.id === activeSpec.value) ?? service.value?.plans[0]);
const money = cents => (cents / 100).toFixed(2);

watch(() => [service.value?.id, route.query.plan], ([, spec]) => { activeSpec.value = typeof spec === 'string' ? spec : ''; }, { immediate: true });

function checkout() {
  if (!service.value || !plan.value) return;
  specSheet.value?.close();
  router.push({ name: 'checkout', params: { id: service.value.id }, query: { plan: plan.value.id } });
}

function purchase() {
  if (service.value.plans.length > 1) specSheet.value.showModal();
  else checkout();
}

function back() {
  if (router.options.history.state.back) router.back();
  else router.push({ name: 'home' });
}

function share() {
  shareLink.value = window.location.href;
  shareSheet.value.showModal();
}
</script>

<template>
  <div class="reference-detail">
    <EntryTopBar title="商品详情" @back="back" />
    <template v-if="service">
      <img v-if="service.image" class="reference-detail-cover" :src="assetUrl(service.image)" alt="" />
      <div class="reference-detail-main">
        <section class="reference-detail-panel reference-detail-summary">
          <h1>{{ service.title }}</h1>
          <div v-if="service.salesText" class="reference-detail-sales">{{ service.salesText }}</div>
          <div class="reference-detail-prices"><strong>￥{{ money(startingPrice(service)) }}</strong><del v-if="service.originPriceCents">￥{{ money(service.originPriceCents) }}</del></div>
          <p v-if="service.summary">{{ service.summary }}</p>
        </section>
        <section v-if="service.description" class="reference-detail-panel">
          <h2>商品说明</h2><p class="reference-detail-description">{{ service.description }}</p>
        </section>
      </div>
      <div class="reference-purchase-bar">
        <button type="button" class="reference-purchase-support" @click="openSupport"><Headset :size="22" />客服</button>
        <button type="button" class="reference-purchase-support" @click="share"><Share2 :size="21" />分享</button>
        <button type="button" class="reference-purchase-action" @click="purchase">立即下单</button>
      </div>
      <dialog ref="specSheet" class="reference-spec-dialog" aria-labelledby="reference-spec-title" @click.self="specSheet.close()">
        <section>
          <button type="button" class="icon-button sheet-close" aria-label="关闭规格选择" @click="specSheet.close()"><X :size="19" /></button>
          <h2 id="reference-spec-title">选择规格</h2>
          <div class="reference-spec-product">
            <img v-if="service.image" :src="assetUrl(service.image)" alt="" />
            <div><strong>{{ service.title }}</strong><p>￥{{ money(plan.priceCents) }}</p></div>
          </div>
          <fieldset class="reference-spec-options">
            <legend class="sr-only">商品规格</legend>
            <label v-for="option in service.plans" :key="option.id" :class="{ selected: plan.id === option.id }">
              <input type="radio" name="reference-spec" :checked="plan.id === option.id" @change="activeSpec = option.id" />{{ option.name }}
            </label>
          </fieldset>
          <div class="reference-spec-actions">
            <button type="button" class="reference-purchase-secondary" @click="specSheet.close(); openSupport()">联系客服</button>
            <button type="button" class="reference-purchase-action" @click="checkout">立即购买</button>
          </div>
        </section>
      </dialog>
      <dialog ref="shareSheet" class="reference-notice-dialog" aria-label="分享商品" @click.self="shareSheet.close()">
        <section><h2>分享商品</h2><label class="field"><span>商品链接</span><input :value="shareLink" readonly @focus="$event.target.select()" /></label><button type="button" class="button button-primary" @click="shareSheet.close()">关闭</button></section>
      </dialog>
    </template>
    <EmptyState v-else title="商品已移除或不存在" />
  </div>
</template>
