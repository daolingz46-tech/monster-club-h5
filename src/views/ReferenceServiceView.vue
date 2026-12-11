<script setup>
import { computed, inject, nextTick, onMounted, onUnmounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ChevronLeft, ChevronRight, Headset, Share2, X } from '@lucide/vue';
import { assetUrl, startingPrice } from '../shop.js';
import EntryTopBar from '../components/EntryTopBar.vue';
import EmptyState from '../components/EmptyState.vue';

const props = defineProps({ service: { type: Object, default: undefined } });
const route = useRoute();
const router = useRouter();
const openSupport = inject('openSupport');
const specSheet = ref();
const shareSheet = ref();
const mediaDialog = ref();
const activeSpec = ref('');
const specError = ref('');
const shareLink = ref('');
const imageIndex = ref(0);
const pauseGallery = ref(false);
let swipeStart;
let lastSwipe = 0;
let galleryTimer;
const service = computed(() => props.service);
const plan = computed(() => service.value?.plans.find(item => item.id === activeSpec.value));
const images = computed(() => [...new Set([service.value?.image, ...(service.value?.gallery ?? [])].filter(Boolean))]);
const activeImage = computed(() => images.value[imageIndex.value]);
const productNumber = computed(() => service.value?.id.match(/^goods-(\d+)$/)?.[1]);
const money = cents => (cents / 100).toFixed(2);

watch(images, next => { if (imageIndex.value >= next.length) imageIndex.value = 0; });
watch(() => service.value?.id, () => { imageIndex.value = 0; });
watch(() => [service.value?.id, route.query.choose], async ([id, choose]) => {
  activeSpec.value = '';
  specError.value = '';
  specSheet.value?.close();
  if (id && choose === 'spec') {
    await nextTick();
    purchase();
  }
}, { immediate: true, flush: 'post' });
onMounted(() => {
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
    galleryTimer = setInterval(() => {
      if (!pauseGallery.value && !mediaDialog.value?.open && !specSheet.value?.open && images.value.length > 1) showImage(imageIndex.value + 1);
    }, 4500);
  }
});
onUnmounted(() => clearInterval(galleryTimer));

function showImage(index) {
  imageIndex.value = (index + images.value.length) % images.value.length;
}

function finishSwipe(event) {
  const distance = event.changedTouches[0].screenX - swipeStart;
  if (images.value.length > 1 && Math.abs(distance) > 32) {
    lastSwipe = Date.now();
    showImage(imageIndex.value + (distance < 0 ? 1 : -1));
  }
  swipeStart = undefined;
}

function previewImage() {
  if (Date.now() - lastSwipe > 250) mediaDialog.value.showModal();
}

function checkout() {
  if (!service.value) return;
  const chosen = plan.value ?? (service.value.plans.length === 1 ? service.value.plans[0] : undefined);
  if (!chosen) {
    specError.value = '请选择规格。';
    specSheet.value?.querySelector('input[type="radio"]')?.focus();
    return;
  }
  specSheet.value?.close();
  router.push({ name: 'checkout', params: { id: service.value.id }, query: { plan: chosen.id, member: route.query.member } });
}

function purchase() {
  if (service.value.plans.length === 1) { checkout(); return; }
  activeSpec.value = '';
  specError.value = '';
  if (!specSheet.value.open) specSheet.value.showModal();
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
    <EntryTopBar :title="productNumber ? `商品详情(编号:${productNumber})` : '商品详情'" @back="back" />
    <template v-if="service">
      <div v-if="activeImage" class="reference-detail-gallery" @mouseenter="pauseGallery = true" @mouseleave="pauseGallery = false" @focusin="pauseGallery = true" @focusout="pauseGallery = false">
        <button type="button" class="reference-detail-preview" aria-label="放大商品图片" @click="previewImage" @touchstart.passive="swipeStart = $event.touches[0].screenX" @touchend.passive="finishSwipe">
          <img class="reference-detail-cover" :src="assetUrl(activeImage)" :alt="service.title" />
        </button>
        <div v-if="images.length > 1" class="reference-swiper-dots" role="group" aria-label="商品图片">
          <button v-for="(image, index) in images" :key="image" type="button" :aria-label="`显示第 ${index + 1} 张商品图片`" :aria-pressed="imageIndex === index" @click="showImage(index)" />
        </div>
        <dialog ref="mediaDialog" class="reference-media-dialog" aria-label="商品大图" @click.self="mediaDialog.close()">
          <button type="button" class="icon-button" aria-label="关闭商品大图" @click="mediaDialog.close()"><X :size="23" /></button>
          <template v-if="images.length > 1">
            <button type="button" class="icon-button reference-gallery-prev" aria-label="上一张" @click="showImage(imageIndex - 1)"><ChevronLeft :size="24" /></button>
            <button type="button" class="icon-button reference-gallery-next" aria-label="下一张" @click="showImage(imageIndex + 1)"><ChevronRight :size="24" /></button>
          </template>
          <img :src="assetUrl(activeImage)" :alt="service.title" />
        </dialog>
      </div>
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
            <div><strong>{{ service.title }}</strong><p>￥{{ money(plan?.priceCents ?? startingPrice(service)) }}</p></div>
          </div>
          <p class="reference-spec-selection">已选 {{ plan?.name || '请选择规格' }}</p>
          <fieldset class="reference-spec-options">
            <legend class="sr-only">商品规格</legend>
            <label v-for="option in service.plans" :key="option.id" :class="{ selected: plan?.id === option.id }">
              <input type="radio" name="reference-spec" :checked="plan?.id === option.id" @change="activeSpec = option.id; specError = ''" />{{ option.name }}
            </label>
          </fieldset>
          <p v-if="specError" class="reference-spec-error" role="alert">{{ specError }}</p>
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
