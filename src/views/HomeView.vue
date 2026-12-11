<script setup>
import { computed, ref, watch } from 'vue';
import { ArrowRight, ArrowUpRight, ChevronRight, Megaphone, Search } from '@lucide/vue';
import { content } from '../content/store.js';
import { artworkIcons, assetUrl } from '../shop.js';
import PostRow from '../components/PostRow.vue';
import ServiceCard from '../components/ServiceCard.vue';
import ReferenceHomeView from './ReferenceHomeView.vue';

const currentSlide = ref(0);
const visibleBlocks = computed(() => content.value.home.sections.filter(block => block.visible));
const slide = computed(() => content.value.home.slides[currentSlide.value]);
const announcement = computed(() => content.value.club.announcement);
const featuredServices = computed(() => content.value.services.filter(service => service.enabled && service.featured));
const recentPosts = computed(() => [...content.value.posts].sort((first, second) => second.date.localeCompare(first.date)).slice(0, 3));
const categoryMap = computed(() => new Map(content.value.categories.map(category => [category.id, category])));

watch(() => content.value.home.slides, () => { currentSlide.value = 0; });
</script>

<template>
  <ReferenceHomeView v-if="content.theme.style === 'reference'" />
  <div v-else class="home-page">
    <h1 v-if="!visibleBlocks.some(block => block.id === 'hero')" class="sr-only">{{ content.club.name }}</h1>
    <RouterLink class="home-search" :to="{ name: 'services', query: { focus: 'search' } }">
      <Search :size="18" /> <span>搜索服务或玩法</span> <ChevronRight :size="17" />
    </RouterLink>

    <template v-for="block in visibleBlocks" :key="block.id">
      <section v-if="block.id === 'hero' && slide" class="hero-panel" aria-label="店铺首页">
        <img v-if="slide.image" class="hero-photo" :src="assetUrl(slide.image)" alt="" fetchpriority="high" />
        <div class="hero-copy">
          <h1>{{ slide.title }}</h1>
          <p v-if="slide.description">{{ slide.description }}</p>
          <RouterLink v-if="slide.buttonText" :to="slide.buttonTarget" class="button button-primary hero-button">{{ slide.buttonText }} <ArrowRight :size="18" /></RouterLink>
        </div>
        <div v-if="content.home.slides.length > 1" class="hero-controls" aria-label="切换轮播">
          <button v-for="(item, index) in content.home.slides" :key="item.id" type="button" :aria-pressed="currentSlide === index" :aria-label="`显示第 ${index + 1} 张轮播图`" @click="currentSlide = index"><span /></button>
        </div>
      </section>

      <component
        :is="announcement.postId ? 'RouterLink' : 'div'"
        v-else-if="block.id === 'announcement'"
        v-bind="announcement.postId ? { to: { name: 'updates', params: { id: announcement.postId } } } : {}"
        class="announcement"
      >
        <span class="announcement-label"><Megaphone :size="17" />{{ announcement.label }}</span>
        <span class="announcement-text">{{ announcement.text }}</span>
        <ChevronRight v-if="announcement.postId" :size="17" class="announcement-arrow" />
      </component>

      <section v-else-if="block.id === 'categories' && content.categories.length" class="home-section" aria-labelledby="home-categories">
        <div class="section-heading"><h2 id="home-categories">{{ content.home.headings.categories }}</h2></div>
        <div class="category-grid">
          <RouterLink v-for="category in content.categories" :key="category.id" :to="{ name: 'services', query: { category: category.id } }" class="category-card">
            <span class="category-icon"><component :is="artworkIcons[category.icon]" :size="22" :stroke-width="1.75" /></span>
            <span class="category-copy"><strong>{{ category.title }}</strong><span v-if="category.description">{{ category.description }}</span></span>
            <ArrowUpRight class="category-arrow" :size="17" />
          </RouterLink>
        </div>
      </section>

      <section v-else-if="block.id === 'featured' && featuredServices.length" class="home-section" aria-labelledby="home-featured">
        <div class="section-heading">
          <h2 id="home-featured">{{ content.home.headings.featured }}</h2>
          <RouterLink :to="{ name: 'services' }" class="section-link">全部服务 <ArrowUpRight :size="16" /></RouterLink>
        </div>
        <div class="services-grid home-services">
          <ServiceCard v-for="service in featuredServices" :key="service.id" :service="service" :category="categoryMap.get(service.categoryId)" />
        </div>
      </section>

      <section v-else-if="block.id === 'updates' && recentPosts.length" class="home-section" aria-labelledby="home-updates">
        <div class="section-heading">
          <h2 id="home-updates">{{ content.home.headings.updates }}</h2>
          <RouterLink :to="{ name: 'updates' }" class="section-link">查看全部 <ArrowUpRight :size="16" /></RouterLink>
        </div>
        <div class="post-list"><PostRow v-for="post in recentPosts" :key="post.id" :post="post" /></div>
      </section>
    </template>
  </div>
</template>
