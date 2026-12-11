<script setup>
import { ref } from 'vue';
import { Menu } from '@lucide/vue';
import { content } from '../content/store.js';
import { previewAssetUrl } from '../shop.js';
import { sortOptions } from '../useCatalog.js';

const props = defineProps({
  category: { type: Object, default: undefined },
  subCategory: { type: String, default: '' },
  sort: { type: String, default: 'recommended' },
});

const emit = defineEmits(['category', 'subCategory', 'sort']);
const filterOpen = ref(false);
const pendingSort = ref('recommended');

function toggleFilter() {
  pendingSort.value = props.sort;
  filterOpen.value = !filterOpen.value;
}

function applySort(value) {
  emit('sort', value);
  filterOpen.value = false;
}
</script>

<template>
  <div v-if="content.categories.length" class="reference-catalog-filters">
    <div class="reference-main-categories" role="group" aria-label="商品主分类">
      <button v-for="item in content.categories" :key="item.id" type="button" :aria-pressed="item.id === category?.id" @click="$emit('category', item.id)">
        <span><img v-if="item.image" :src="previewAssetUrl(item.image)" alt="" loading="lazy" decoding="async" />{{ item.title }}</span>
      </button>
    </div>
    <div class="reference-catalog-filter-row">
      <div class="reference-sub-categories" role="group" aria-label="商品子分类">
        <button type="button" :aria-pressed="!subCategory" @click="$emit('subCategory', '')">全部分类</button>
        <button v-for="item in category?.children" :key="item.id" type="button" :aria-pressed="item.id === subCategory" @click="$emit('subCategory', item.id)">{{ item.title }}</button>
      </div>
      <button class="reference-sort-toggle" type="button" aria-label="筛选" :aria-expanded="filterOpen" @click="toggleFilter"><Menu :size="17" /></button>
      <template v-if="filterOpen">
        <button class="reference-filter-dismiss" type="button" aria-label="关闭筛选" @click="filterOpen = false" />
        <div class="reference-filter-popover" role="group" aria-label="排序">
          <p>排序</p>
          <div class="reference-sort-options">
            <button v-for="(label, value) in sortOptions" :key="value" type="button" :aria-pressed="pendingSort === value" @click="pendingSort = value">{{ label }}</button>
          </div>
          <div class="reference-sort-actions">
            <button type="button" @click="applySort('recommended')">重置</button>
            <button type="button" @click="applySort(pendingSort)">确定</button>
          </div>
        </div>
      </template>
    </div>
  </div>
</template>
