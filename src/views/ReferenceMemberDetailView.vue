<script setup>
import { computed, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { X } from '@lucide/vue';
import { content } from '../content/store.js';
import { memberCanServe } from '../commerce.js';
import { assetUrl } from '../shop.js';
import EmptyState from '../components/EmptyState.vue';
import EntryTopBar from '../components/EntryTopBar.vue';
import ReferenceProductGrid from '../components/ReferenceProductGrid.vue';

const route = useRoute();
const router = useRouter();
const shop = computed(() => content.value);
const member = computed(() => shop.value.members.find(item => item.id === route.params.id));
const shopSheet = ref();
const avatarSheet = ref();
const chooseProduct = ref(false);
const products = computed(() => member.value ? shop.value.services.filter(product => product.enabled && memberCanServe(member.value, product, shop.value.theme.style)) : []);

function back() {
  if (router.options.history.state.back) router.back();
  else router.push({ name: 'members' });
}

function openShop() {
  chooseProduct.value = true;
  shopSheet.value.showModal();
}
</script>

<template>
  <div class="reference-detail reference-member-profile">
    <EntryTopBar title="打手主页" @back="back" />
    <template v-if="member">
      <div class="reference-member-hero" :class="{ 'has-image': member.image }">
        <img v-if="member.image" :src="assetUrl(member.image)" alt="" />
      </div>
      <section class="reference-member-profile-card reference-detail-panel">
        <button v-if="member.image" type="button" class="reference-member-profile-avatar" aria-label="放大头像" @click="avatarSheet.showModal()"><img :src="assetUrl(member.image)" alt="" /></button>
        <span v-else class="reference-member-profile-avatar">{{ member.name.slice(0, 2) }}</span>
        <div><h1>{{ member.name }}</h1><p>{{ member.group || member.role }}</p></div>
        <span class="status-tag" :class="{ active: member.available }">{{ member.available ? '可预约' : '暂不可约' }}</span>
      </section>
      <section v-if="member.bio" class="reference-member-profile-bio reference-detail-panel">
        <h2>TA的介绍</h2><p class="reference-detail-description">{{ member.bio }}</p>
      </section>
      <div class="reference-purchase-bar">
        <button type="button" class="reference-purchase-action" :disabled="!products.length" @click="openShop">{{ products.length ? '点单' : '暂不可点单' }}</button>
      </div>
      <dialog ref="shopSheet" class="reference-spec-dialog reference-member-shop" aria-label="选择商品" @close="chooseProduct = false" @click.self="shopSheet.close()">
        <section>
          <h2>选择商品</h2>
          <button type="button" class="icon-button sheet-close" aria-label="关闭商品选择" @click="shopSheet.close()"><X :size="19" /></button>
          <ReferenceProductGrid v-if="chooseProduct" :products="products" :member-id="member.id" />
        </section>
      </dialog>
      <dialog v-if="member.image" ref="avatarSheet" class="reference-media-dialog" aria-label="打手头像" @click.self="avatarSheet.close()">
        <button type="button" class="icon-button" aria-label="关闭打手头像" @click="avatarSheet.close()"><X :size="23" /></button><img :src="assetUrl(member.image)" :alt="member.name" />
      </dialog>
    </template>
    <EmptyState v-else title="打手资料暂不可用" />
  </div>
</template>
