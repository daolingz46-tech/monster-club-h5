<script setup>
import { computed, ref, watch } from 'vue';
import { ArrowRight, ClipboardCheck } from '@lucide/vue';
import { orderStatusLabel, shortOrderNumber } from '../order-display.js';
import { formatPrice } from '../shop.js';
import OrderProof from './OrderProof.vue';
import OrderSteps from './OrderSteps.vue';

const props = defineProps({
  record: { type: Object, required: true },
  members: { type: Array, required: true },
  busy: Boolean,
  uploading: Boolean,
  notice: { type: String, default: '' },
});
const emit = defineEmits(['act', 'upload']);
const assigneeId = ref('');
watch(() => [props.record.id, props.record.assigneeId], () => { assigneeId.value = props.record.assigneeId ?? ''; }, { immediate: true });

const actions = computed(() => props.record.availableActions ?? []);
const descriptions = {
  'confirm-payment': ['核实付款', '核对实际到账金额后确认收款。'],
  'confirm-acceptance': ['确认接单', '确认接单后，买家会看到订单进入服务中。'],
  'mark-accepted': ['核对接单截图', '核对截图后，标记这笔订单已接单。'],
  complete: ['结单', '服务完成后确认结单。'],
};
const buttonLabels = {
  'confirm-payment': '确认收款',
  'confirm-acceptance': '确认接单，开始服务',
  'mark-accepted': '标记已接单',
  complete: '确认结单',
};
const action = computed(() => Object.keys(descriptions).find(value => actions.value.includes(value)));
const assignmentOpen = computed(() => ['pending', 'accepted', 'serving'].includes(props.record.status) && props.record.paymentStatus === 'confirmed');
const assignedChanged = computed(() => assigneeId.value !== (props.record.assigneeId ?? ''));

function act() {
  emit('act', action.value, action.value === 'confirm-acceptance' ? { assigneeId: assigneeId.value } : {});
}

function cancel() {
  const prompt = props.record.paymentStatus === 'confirmed' ? '确认取消这笔已收款订单？如需退款，请核对并另行退款。' : '确认取消这笔订单？';
  if (window.confirm(prompt)) emit('act', 'cancel');
}
</script>

<template>
  <article class="reading-panel admin-order-workflow">
    <header class="admin-order-summary">
      <div><span class="admin-order-number">订单 {{ shortOrderNumber(record.id) }}</span><h2>{{ record.serviceTitle }}</h2></div>
      <div><span class="status-tag">{{ orderStatusLabel(record) }}</span><strong>¥{{ formatPrice(record.totalCents) }}</strong></div>
    </header>
    <OrderSteps :order="record" />

    <section v-if="action || record.canUploadAcceptanceProof || assignmentOpen || record.paymentProof || record.acceptanceProof" class="admin-next-action">
      <div v-if="action || record.canUploadAcceptanceProof" class="admin-next-heading">
        <ClipboardCheck :size="19" />
        <div><h3>{{ action ? descriptions[action][0] : '上传接单截图' }}</h3><p>{{ action ? descriptions[action][1] : '上传游戏内接单截图后，即可标记已接单。' }}</p></div>
      </div>
      <div v-if="record.paymentProof || record.canUploadAcceptanceProof || record.acceptanceProof" class="admin-order-proofs">
        <OrderProof v-if="record.paymentProof" label="付款凭证" :proof="record.paymentProof" />
        <OrderProof v-if="record.canUploadAcceptanceProof || record.acceptanceProof" label="接单截图" :proof="record.acceptanceProof" :can-upload="record.canUploadAcceptanceProof" :busy="busy" :uploading="uploading" @upload="file => emit('upload', file)" />
      </div>
      <div v-if="assignmentOpen" class="admin-assignment-controls">
        <label class="field"><span>接单打手</span><select v-model="assigneeId" :disabled="busy || uploading">
          <option value="">{{ action === 'confirm-acceptance' ? '稍后分配' : '未分配' }}</option>
          <option v-if="record.assigneeId && !members.some(member => member.id === record.assigneeId)" :value="record.assigneeId">{{ record.assignee }}</option>
          <option v-for="member in members" :key="member.id" :value="member.id">{{ member.name }}</option>
        </select></label>
        <button v-if="assignedChanged && action !== 'confirm-acceptance'" type="button" class="button button-secondary" :disabled="busy || uploading" @click="emit('act', 'assign', { assigneeId })">保存打手</button>
      </div>
      <button v-if="action" type="button" class="button button-primary" :disabled="busy || uploading" @click="act">{{ busy ? '正在保存…' : buttonLabels[action] }} <ArrowRight :size="16" /></button>
    </section>
    <p v-if="notice" class="feedback success" role="status">{{ notice }}</p>

    <dl class="admin-facts admin-order-facts">
      <div><dt>规格与数量</dt><dd>{{ record.planName }} × {{ record.quantity }}</dd></div>
      <div v-if="record.buyerPhone"><dt>买家手机号</dt><dd>{{ record.buyerPhone }}</dd></div>
      <div v-if="record.gameId"><dt>游戏编号</dt><dd>{{ record.gameId }}</dd></div>
      <div v-if="record.platform"><dt>区服</dt><dd>{{ record.platform }}</dd></div>
      <div v-if="record.preferredMember"><dt>意向打手</dt><dd>{{ record.preferredMember }}</dd></div>
      <div v-if="record.addons?.length"><dt>附加服务</dt><dd>{{ record.addons.map(item => item.name).join('、') }}</dd></div>
      <div v-if="record.note"><dt>备注</dt><dd>{{ record.note }}</dd></div>
    </dl>
    <button v-if="actions.includes('cancel')" type="button" class="button button-quiet admin-order-cancel" :disabled="busy || uploading" @click="cancel">取消订单</button>
  </article>
</template>
