import { computed, ref } from 'vue';
import { content } from './content/store.js';
import { startingPrice } from './shop.js';

export const sortOptions = {
  recommended: '综合',
  sales: '销量',
  latest: '最新',
  asc: '价格低',
  desc: '价格高',
};

export const salesCount = service => Number(service.salesText.replace(/[^0-9]/g, '')) || 0;

export function useCatalog(keyword, initialCategory = '', initialChild = '') {
  const categoryId = ref(initialCategory);
  const subCategoryId = ref(initialChild);
  const sort = ref('recommended');
  const category = computed(() => content.value.categories.find(item => item.id === categoryId.value) ?? content.value.categories[0]);
  const selectedChild = computed(() => category.value?.children.find(item => item.id === subCategoryId.value)?.id ?? '');
  const products = computed(() => {
    const query = keyword.value.trim().toLowerCase();
    const results = content.value.services.filter(service => {
      const matchesCategory = !category.value || service.categoryId === category.value.id;
      const matchesChild = !selectedChild.value || service.subCategoryId === selectedChild.value;
      const matchesSearch = !query || `${service.title} ${service.summary}`.toLowerCase().includes(query);
      return service.enabled && matchesCategory && matchesChild && matchesSearch;
    });
    if (sort.value === 'asc') return results.sort((first, second) => startingPrice(first) - startingPrice(second));
    if (sort.value === 'desc') return results.sort((first, second) => startingPrice(second) - startingPrice(first));
    if (sort.value === 'sales') return results.sort((first, second) => salesCount(second) - salesCount(first));
    if (sort.value === 'latest') return results.sort((first, second) => second.id.localeCompare(first.id, undefined, { numeric: true }));
    return results;
  });

  function changeCategory(id) {
    categoryId.value = id;
    subCategoryId.value = '';
  }

  return { category, selectedChild, subCategoryId, sort, products, changeCategory };
}
