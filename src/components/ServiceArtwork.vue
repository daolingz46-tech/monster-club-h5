<script setup>
import { computed, ref, watch } from 'vue';
import { artworkIcons, assetUrl, previewAssetUrl } from '../shop.js';

const props = defineProps({
  service: { type: Object, required: true },
  category: { type: Object, default: undefined },
  eager: { type: Boolean, default: false },
});

const photoFailed = ref(false);
watch(() => props.service.image, () => { photoFailed.value = false; });
const artIcon = computed(() => artworkIcons[props.category?.icon] ?? artworkIcons.team);
</script>

<template>
  <div class="service-art" :class="`tone-${service.tone}`" aria-hidden="true">
    <img v-if="service.image && !photoFailed" :src="eager ? assetUrl(service.image) : previewAssetUrl(service.image)" alt="" :loading="eager ? 'eager' : 'lazy'" :fetchpriority="eager ? 'auto' : 'low'" decoding="async" @error="photoFailed = true" />
    <component :is="artIcon" v-else class="service-art-mark" :size="52" :stroke-width="1.15" />
  </div>
</template>
