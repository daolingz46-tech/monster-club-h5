<script setup>
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { Volume2, X } from '@lucide/vue';
import { content } from '../content/store.js';
import { assetUrl, compactAssetUrl, previewAssetUrl } from '../shop.js';
import { sortOptions, useCatalog } from '../useCatalog.js';
import ReferenceSearch from '../components/ReferenceSearch.vue';
import ReferenceCatalogFilters from '../components/ReferenceCatalogFilters.vue';
import ReferenceProductGrid from '../components/ReferenceProductGrid.vue';
import PostRow from '../components/PostRow.vue';

const router = useRouter();
const route = useRoute();
const keyword = ref('');
const input = ref('');
const current = ref(0);
const mediaDialog = ref();
const noticeDialog = ref();
const openImage = ref('');
const isPaused = ref(false);
let timer;
let swipeStart;
let lastSwipe = 0;

const home = computed(() => content.value.home);
const blocks = computed(() => home.value.sections.filter(block => block.visible));
const channel = new URLSearchParams(window.location.search).get('channel') === 'wechat' || /MicroMessenger/i.test(navigator.userAgent) ? 'wechat' : 'h5';
const slides = computed(() => home.value.slides.filter(item => item.showOn.includes(channel)));
const shortcuts = computed(() => home.value.shortcuts.filter(item => item.showOn.includes(channel)));
const slide = computed(() => slides.value[current.value]);
const { category, categoryId, selectedChild, subCategoryId, sort, products } = useCatalog(keyword);

const queryText = value => typeof value === 'string' ? value : '';
watch(() => [route.query.category, route.query.sub, route.query.sort, route.query.q], ([parent, child, order, term], previous) => {
  categoryId.value = queryText(parent);
  subCategoryId.value = queryText(child);
  sort.value = Object.hasOwn(sortOptions, queryText(order)) ? order : 'recommended';
  keyword.value = queryText(term);
  if (!previous || previous[3] !== term) input.value = keyword.value;
}, { immediate: true });

function updateCatalog(changes) {
  router.replace({ name: 'home', query: { ...route.query, ...changes } });
}

function selectSlide(index) {
  if (!slides.value.length) return;
  current.value = (index + slides.value.length) % slides.value.length;
}

function touchEnd(event) {
  if (swipeStart === undefined) return;
  const delta = event.changedTouches[0].screenX - swipeStart;
  if (Math.abs(delta) > 32) {
    lastSwipe = Date.now();
    selectSlide(current.value + (delta < 0 ? 1 : -1));
  }
  swipeStart = undefined;
}

function showImage(path) {
  if (!path) return;
  openImage.value = assetUrl(path);
  mediaDialog.value.showModal();
}

function activateSlide() {
  if (Date.now() - lastSwipe < 250) return;
  if (slide.value?.buttonText) router.push(slide.value.buttonTarget);
  else showImage(slide.value?.image);
}

function openInitialNotice() {
  if (!home.value.noticeAuto || !home.value.noticeDetail || !blocks.value.some(block => block.id === 'announcement')) return;
  const key = 'club-storefront.notice.v1';
  const marker = `${content.value.club.name}:${home.value.noticeDetail}`;
  try {
    if (sessionStorage.getItem(key) === marker) return;
    sessionStorage.setItem(key, marker);
  } catch {}
  noticeDialog.value.showModal();
}

watch(slides, () => { current.value = 0; });
onMounted(async () => {
  openInitialNotice();
  if (route.query.category) {
    await nextTick();
    document.querySelector('.reference-catalog-filters')?.scrollIntoView({ block: 'start' });
  }
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  timer = window.setInterval(() => { if (!isPaused.value) selectSlide(current.value + 1); }, 4500);
});
onUnmounted(() => clearInterval(timer));
</script>

<template>
  <div class="reference-home">
    <h1 class="sr-only">{{ content.club.name }}</h1>
    <ReferenceSearch v-model="input" @search="updateCatalog({ q: $event || undefined })" />
    <template v-for="block in blocks" :key="block.id">
      <section v-if="block.id === 'hero' && slide" class="reference-swiper" :style="{ '--banner-height': `${home.bannerHeight}px` }" aria-label="轮播图" @mouseenter="isPaused = true" @mouseleave="isPaused = false" @focusin="isPaused = true" @focusout="isPaused = false" @touchstart.passive="swipeStart = $event.touches[0].screenX" @touchend.passive="touchEnd">
        <button type="button" class="reference-banner-button" :aria-label="slide.buttonText || `查看${slide.title}`" @click="activateSlide">
          <picture v-if="slide.image">
            <source media="(max-width: 680px)" :srcset="compactAssetUrl(slide.image)" />
            <img :src="assetUrl(slide.image)" :alt="slide.title" fetchpriority="high" />
          </picture>
          <span v-else>{{ slide.title }}</span>
        </button>
        <div v-if="slides.length > 1" class="reference-swiper-dots">
          <button v-for="(item, i) in slides" :key="item.id" type="button" :aria-label="`显示第 ${i + 1} 张轮播图`" :aria-pressed="current === i" @click="selectSlide(i)" />
        </div>
      </section>

      <button v-else-if="block.id === 'announcement'" type="button" class="reference-announcement" @click="noticeDialog.showModal()">
        <Volume2 :size="17" /><span class="reference-announcement-track"><span>{{ content.club.announcement.text }}</span></span>
      </button>

      <button v-else-if="block.id === 'banner' && home.bannerImage" type="button" class="reference-info-banner" aria-label="查看活动图片" @click="showImage(home.bannerImage)">
        <picture>
          <source media="(max-width: 680px)" :srcset="compactAssetUrl(home.bannerImage)" />
          <img :src="assetUrl(home.bannerImage)" alt="俱乐部通栏图片" loading="lazy" decoding="async" />
        </picture>
      </button>

      <div v-else-if="block.id === 'shortcuts' && shortcuts.length" class="reference-shortcuts" :style="{ '--shortcut-columns': home.shortcutColumns }">
        <template v-for="shortcut in shortcuts" :key="shortcut.id">
          <component :is="shortcut.href ? 'a' : 'RouterLink'" :to="shortcut.href ? undefined : { name: shortcut.target }" :href="shortcut.href || undefined" :style="{ color: shortcut.color }">
            <img v-if="shortcut.image" :src="previewAssetUrl(shortcut.image)" alt="" loading="lazy" decoding="async" />
            <span>{{ shortcut.title }}</span>
          </component>
        </template>
      </div>

      <ReferenceCatalogFilters v-else-if="block.id === 'categories'" :category="category" :sub-category="selectedChild" :sort="sort" @category="updateCatalog({ category: $event, sub: undefined })" @sub-category="updateCatalog({ sub: $event || undefined })" @sort="updateCatalog({ sort: $event === 'recommended' ? undefined : $event, sub: undefined })" />
      <ReferenceProductGrid v-else-if="block.id === 'featured'" :products="products" :searching="Boolean(keyword)" />
      <section v-else-if="block.id === 'updates' && content.posts.length" class="reference-home-updates">
        <h2>{{ home.headings.updates }}</h2><div class="post-list"><PostRow v-for="post in content.posts" :key="post.id" :post="post" /></div>
      </section>
    </template>

    <dialog ref="mediaDialog" class="reference-media-dialog" aria-label="查看图片" @click.self="mediaDialog.close()">
      <button type="button" class="icon-button" aria-label="关闭图片" @click="mediaDialog.close()"><X :size="23" /></button>
      <img v-if="openImage" :src="openImage" alt="俱乐部活动图片" />
    </dialog>
    <dialog ref="noticeDialog" class="reference-notice-dialog" aria-labelledby="reference-notice-title" @click.self="noticeDialog.close()">
      <section class="reference-notice-content">
        <h2 id="reference-notice-title">{{ content.club.announcement.label }}</h2>
        <button class="reference-notice-close" type="button" aria-label="关闭公告" @click="noticeDialog.close()"><X :size="16" /></button>
        <p>{{ home.noticeDetail || content.club.announcement.text }}</p>
        <button type="button" class="reference-notice-confirm" @click="noticeDialog.close()">关闭</button>
      </section>
    </dialog>
  </div>
</template>
