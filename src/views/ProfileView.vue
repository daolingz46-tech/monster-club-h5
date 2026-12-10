<script setup>
import { inject } from 'vue';
import { ChevronRight, ClipboardList, Headset, NotebookText, Settings2, UserRound } from '@lucide/vue';
import { content } from '../content/store.js';
import ReferenceProfileView from './ReferenceProfileView.vue';

const openSupport = inject('openSupport');
</script>

<template>
  <ReferenceProfileView v-if="content.theme.style === 'reference'" />
  <div v-else class="page-stack profile-page">
    <header class="page-heading"><h1>我的</h1></header>
    <section class="profile-intro reading-panel"><span class="panel-icon"><UserRound :size="25" /></span><div><h2>{{ content.club.name }}</h2><p>{{ content.club.tagline }}</p></div></section>
    <div class="profile-actions">
      <RouterLink class="profile-row" :to="{ name: 'orders' }"><ClipboardList :size="21" /><span>我的订单</span><ChevronRight :size="19" /></RouterLink>
      <button type="button" class="profile-row" @click="openSupport"><Headset :size="21" /><span>联系俱乐部</span><ChevronRight :size="19" /></button>
      <RouterLink class="profile-row" :to="{ name: 'updates' }"><NotebookText :size="21" /><span>俱乐部动态</span><ChevronRight :size="19" /></RouterLink>
      <RouterLink class="profile-row" :to="{ name: 'editor' }"><Settings2 :size="21" /><span>店铺内容编辑</span><ChevronRight :size="19" /></RouterLink>
    </div>
  </div>
</template>
