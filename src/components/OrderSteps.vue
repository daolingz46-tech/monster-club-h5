<script setup>
import { computed } from 'vue';
import { Check } from '@lucide/vue';

const props = defineProps({ order: { type: Object, required: true } });
const stages = ['付款', '接单', '服务中', '结单'];
const active = computed(() => {
  if (props.order.status === 'completed') return stages.length;
  if (props.order.status === 'serving') return 2;
  if (['pending', 'accepted'].includes(props.order.status) && props.order.paymentStatus === 'confirmed') return 1;
  return 0;
});

function stepState(index) {
  if (index === 0 && props.order.paymentStatus === 'unknown' && active.value > 0) return 'unverified';
  return index < active.value ? 'done' : index === active.value ? 'current' : 'upcoming';
}
</script>

<template>
  <ol v-if="order.status !== 'cancelled'" class="order-steps" aria-label="订单进度">
    <li v-for="(stage, index) in stages" :key="stage" :data-step="stepState(index)" :aria-current="index === active ? 'step' : undefined">
      <span class="order-step-dot" aria-hidden="true"><Check v-if="stepState(index) === 'done'" :size="13" /><span v-else>{{ index + 1 }}</span></span>
      <span>{{ stepState(index) === 'unverified' ? '付款待核实' : stage }}</span>
    </li>
  </ol>
</template>
