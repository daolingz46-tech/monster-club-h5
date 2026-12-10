<script setup>
defineProps({ label: { type: String, default: '价格（元）' } });
const cents = defineModel({ type: Number, required: true });

function updatePrice(event) {
  const input = event.target;
  cents.value = input.validity.valid && input.value !== '' ? Math.round(input.valueAsNumber * 100) : Number.NaN;
}
</script>

<template>
  <label class="field">
    <span>{{ label }}</span>
    <input type="number" min="0" max="1000000" step="0.01" :value="Number.isFinite(cents) ? cents / 100 : ''" @input="updatePrice" />
  </label>
</template>
