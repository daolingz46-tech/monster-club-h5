<script setup>
defineProps({
  label: { type: String, required: true },
  type: { type: String, default: 'text' },
  rows: { type: Number, default: 3 },
  placeholder: { type: String, default: '' },
});
const model = defineModel({ type: String, required: true });
</script>

<template>
  <label class="field">
    <span>{{ label }}</span>
    <textarea v-if="type === 'textarea'" v-model="model" :rows="rows" :placeholder="placeholder" />
    <input v-else v-model="model" :type="type" :placeholder="placeholder" />
  </label>
</template>
