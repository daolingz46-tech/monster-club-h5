<script setup>
import { computed, provide, ref, watchEffect } from 'vue';
import { useRoute } from 'vue-router';
import { ArrowUpRight, ClipboardList, Crosshair, Headset, House, LayoutGrid, MessageCircle, UserRound, UsersRound, X } from '@lucide/vue';
import { content } from './content/store.js';
import { assetUrl, isAccentLight } from './shop.js';

const route = useRoute();
const supportDialog = ref();
const club = computed(() => content.value.club);
const theme = computed(() => content.value.theme);

const navIcons = { home: House, services: LayoutGrid, members: UsersRound, orders: ClipboardList, messages: MessageCircle, profile: UserRound };
const referenceAssets = { home: 'home', services: 'cate', members: 'dashou', messages: 'message', profile: 'my' };
const navItems = computed(() => content.value.navigation.filter(item => item.visible).map(item => ({
  name: item.id,
  label: item.label,
  icon: navIcons[item.id],
  image: item.image,
  activeImage: item.activeImage,
  asset: theme.value.style === 'reference' ? referenceAssets[item.id] : undefined,
})));

function navImage(item, active) {
  if (active && item.activeImage) return item.activeImage;
  if (item.image) return item.image;
  return item.asset ? `/media/reference/nav-${item.asset}${active ? '-active' : ''}.png` : '';
}

const themeStyle = computed(() => {
  const accent = theme.value.accent;
  const light = isAccentLight(accent);
  const reference = theme.value.style === 'reference';
  return {
    '--accent': accent,
    '--accent-text': reference && light ? `color-mix(in srgb, ${accent} 58%, #402700)` : light ? accent : `color-mix(in srgb, ${accent} 35%, white)`,
    '--on-accent': reference && light ? '#322409' : light ? '#000000' : '#ffffff',
  };
});

function openSupport() {
  if (!supportDialog.value.open) supportDialog.value.showModal();
}

function closeSupport() {
  supportDialog.value.close();
}

function focusContent() {
  document.getElementById('main-content')?.focus();
}

provide('openSupport', openSupport);

watchEffect(() => {
  document.title = route.meta.standalone ? route.meta.title : route.meta.title ? `${route.meta.title} · ${club.value.name}` : club.value.name;
});
</script>

<template>
  <RouterView v-if="route.meta.standalone" :style="themeStyle" />
  <div v-else class="storefront" :class="{ 'focus-page': route.meta.focusPage, 'reference-storefront': theme.style === 'reference' }" :data-route="route.name" :style="themeStyle">
    <a class="skip-link" href="#main-content" @click.prevent="focusContent">跳到正文</a>
    <header class="site-header">
      <div class="layout header-inner">
        <RouterLink :to="{ name: 'home' }" class="brand" aria-label="返回首页">
          <span class="brand-mark"><img v-if="club.logo" :src="assetUrl(club.logo)" alt="" /><Crosshair v-else :size="22" :stroke-width="2.4" /></span>
          <span class="brand-copy">
            <strong>{{ club.name }}</strong>
            <span>{{ club.tagline }}</span>
          </span>
        </RouterLink>
        <nav class="main-nav" aria-label="主导航">
          <RouterLink v-for="item in navItems" :key="item.name" :to="{ name: item.name }">{{ item.label }}</RouterLink>
        </nav>
        <button type="button" class="button button-quiet header-support" aria-haspopup="dialog" @click="openSupport">
          <Headset :size="17" /> <span>联系俱乐部</span><span class="support-mobile-label">客服</span>
        </button>
      </div>
    </header>

    <main id="main-content" tabindex="-1" class="layout main-content">
      <RouterView />
    </main>

    <footer class="layout site-footer">
      <span>{{ club.name }} <span class="footer-divider">/</span> {{ club.tagline }}</span>
      <RouterLink :to="{ name: 'updates' }">俱乐部动态 <ArrowUpRight :size="14" /></RouterLink>
    </footer>

    <nav v-if="!route.meta.focusPage" class="mobile-nav" aria-label="移动端主导航" :style="{ '--nav-count': navItems.length }">
      <RouterLink v-for="item in navItems" :key="item.name" :to="{ name: item.name }" custom v-slot="{ href, navigate, isActive, isExactActive }">
        <a :href="href" :class="{ 'router-link-active': isActive }" :aria-current="isExactActive ? 'page' : undefined" @click="navigate">
          <img v-if="navImage(item, isActive)" :src="assetUrl(navImage(item, isActive))" alt="" width="21" height="21" />
          <component v-else :is="item.icon" :size="21" :stroke-width="1.85" />
          <span>{{ item.label }}</span>
        </a>
      </RouterLink>
    </nav>

    <dialog ref="supportDialog" class="support-dialog" aria-labelledby="support-title" @click.self="closeSupport">
      <section class="support-dialog-content">
        <button type="button" class="icon-button dialog-close" aria-label="关闭客服" @click="closeSupport"><X :size="20" /></button>
        <span class="panel-icon"><Headset :size="23" /></span>
        <h2 id="support-title">{{ club.support.title }}</h2>
        <p v-if="club.support.description">{{ club.support.description }}</p>
        <dl v-if="club.support.contact || club.support.hours" class="support-details">
          <div v-if="club.support.contact"><dt>客服账号</dt><dd>{{ club.support.contact }}</dd></div>
          <div v-if="club.support.hours"><dt>服务时间</dt><dd>{{ club.support.hours }}</dd></div>
        </dl>
        <a v-if="club.support.url" :href="club.support.url" rel="noopener noreferrer" target="_blank" class="button button-primary">打开客服 <ArrowUpRight :size="17" /></a>
      </section>
    </dialog>
  </div>
</template>
