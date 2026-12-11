<script setup>
import { computed, onMounted, onUnmounted, ref } from 'vue';
import { ChevronRight, RefreshCw } from '@lucide/vue';
import { api } from '../backend.js';
import { feedbackStatuses, orderStatuses } from '../commerce.js';
import { content } from '../content/store.js';
import { orderStatusLabel, shortOrderNumber } from '../order-display.js';
import { formatPrice } from '../shop.js';
import AdminOrderWorkflow from '../components/AdminOrderWorkflow.vue';

const props = defineProps({ mode: { type: String, required: true } });
const emit = defineEmits(['payment-settings']);
const ordersMode = props.mode === 'orders';
const states = ordersMode ? orderStatuses : feedbackStatuses;
const orderFilters = { '': '全部', 'payment-review': '待核款', unpaid: '待付款', pending: '待接单', serving: '服务中', completed: '已结单', cancelled: '已取消' };
const status = ref('');
const table = ref({ items: [], page: 1, more: false });
const selected = ref(null);
const editStatus = ref('');
const reply = ref('');
const messageBody = ref('');
const messages = ref([]);
const moreMessages = ref(false);
const listBusy = ref(false);
const detailBusy = ref(false);
const uploading = ref(false);
const messageBusy = ref(false);
const notice = ref('');
const error = ref('');
const listError = ref('');
const listLoaded = ref(false);
const newOrderNotice = ref('');
let pendingList = 0;
let pendingMessages = 0;
let requestedPage = 1;
let orderTimer;
const date = new Intl.DateTimeFormat('zh-CN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Shanghai' });
const members = computed(() => content.value.members);

async function load(page = 1, automatic = false) {
  const attempt = ++pendingList;
  requestedPage = page;
  listBusy.value = true;
  try {
    const result = await api(`/admin/${props.mode}?` + new URLSearchParams({ status: status.value, page }));
    if (attempt !== pendingList) return;
    const previous = table.value.items[0];
    const newest = result.items[0];
    if (ordersMode && automatic && listLoaded.value && page === 1 && newest && newest.id !== previous?.id && (!previous || newest.createdAt >= previous.createdAt)) {
      newOrderNotice.value = `收到订单 ${shortOrderNumber(newest.id)}，${orderStatusLabel(newest)}。`;
    }
    if (ordersMode && automatic && page === 1 && listLoaded.value) {
      const old = new Map(table.value.items.map(order => [order.id, order.paymentStatus]));
      const proofSubmitted = result.items.find(order => order.paymentStatus === 'submitted' && old.get(order.id) !== 'submitted');
      if (proofSubmitted) newOrderNotice.value = `订单 ${shortOrderNumber(proofSubmitted.id)} 已提交付款凭证。`;
    }
    table.value = result;
    listLoaded.value = true;
    listError.value = '';
    if (ordersMode) {
      const update = result.items.find(record => record.id === selected.value?.id && record.version > selected.value.version);
      if (update && !detailBusy.value && !uploading.value) applyRecord(update);
      else if (!selected.value && result.items.length) void select(result.items[0]);
    }
  } catch (failure) {
    if (attempt === pendingList) listError.value = failure.message;
  } finally {
    if (attempt === pendingList) listBusy.value = false;
  }
}

function changeFilter(value = status.value) {
  status.value = value;
  if (ordersMode) { selected.value = null; pendingMessages++; }
  table.value = { items: [], page: 1, more: false };
  listLoaded.value = false;
  listError.value = '';
  newOrderNotice.value = '';
  load();
}

function refreshOrders() {
  if (document.visibilityState === 'visible' && !listBusy.value && !detailBusy.value && !uploading.value && navigator.onLine !== false) load(table.value.page, true);
}

onMounted(() => {
  load();
  if (!ordersMode) return;
  orderTimer = setInterval(refreshOrders, 12_000);
  window.addEventListener('online', refreshOrders);
  document.addEventListener('visibilitychange', refreshOrders);
});

onUnmounted(() => {
  pendingList++;
  pendingMessages++;
  clearInterval(orderTimer);
  window.removeEventListener('online', refreshOrders);
  document.removeEventListener('visibilitychange', refreshOrders);
});

function applyRecord(record) {
  selected.value = record;
  editStatus.value = record.status;
  reply.value = record.reply ?? '';
}

async function select(record, scroll = false) {
  if (detailBusy.value || messageBusy.value || uploading.value) return;
  error.value = '';
  notice.value = '';
  if (scroll) newOrderNotice.value = '';
  messageBody.value = '';
  messages.value = [];
  moreMessages.value = false;
  pendingMessages++;
  applyRecord(record);
  if (scroll && window.matchMedia('(max-width: 760px)').matches) {
    requestAnimationFrame(() => document.getElementById('admin-selected-order')?.scrollIntoView({ block: 'start' }));
  }
  if (ordersMode) await loadMessages();
}

async function saveRecord() {
  if (!selected.value || detailBusy.value) return;
  detailBusy.value = true;
  error.value = '';
  notice.value = '';
  try {
    const record = selected.value;
    const next = await api(`/admin/${props.mode}/${record.id}`, {
      method: 'PATCH', body: { version: record.version, status: editStatus.value, reply: reply.value },
    });
    applyRecord({ ...record, ...next });
    notice.value = '反馈处理已保存。';
    await load(table.value.page);
  } catch (failure) { error.value = failure.message; }
  finally { detailBusy.value = false; }
}

const actionNotices = {
  'confirm-payment': '已确认收款。',
  'confirm-acceptance': '已确认接单，订单进入服务中。',
  'mark-accepted': '已标记接单，买家可看接单截图。',
  complete: '订单已结单。',
  cancel: '订单已取消。',
  assign: '接单打手已保存。',
};

async function refreshOrderAfterConflict(record, failure) {
  error.value = failure.message;
  if (failure.status !== 409) return;
  try {
    const current = await api(`/admin/orders/${record.id}`);
    if (selected.value?.id === record.id) applyRecord({ ...record, ...current });
  } catch { /* Keep the original conflict message if refreshing also fails. */ }
}

async function updateOrder(action, fields = {}) {
  if (!selected.value || detailBusy.value || uploading.value) return;
  detailBusy.value = true;
  const record = selected.value;
  error.value = '';
  notice.value = '';
  try {
    const next = await api(`/admin/orders/${record.id}`, {
      method: 'PATCH', body: { version: record.version, ...(action === 'assign' ? fields : { action, ...fields }) },
    });
    applyRecord({ ...record, ...next });
    notice.value = actionNotices[action];
    await Promise.all([load(table.value.page), loadMessages()]);
  } catch (failure) { await refreshOrderAfterConflict(record, failure); }
  finally { detailBusy.value = false; }
}

async function uploadAcceptance(file) {
  if (!selected.value || detailBusy.value || uploading.value) return;
  uploading.value = true;
  const record = selected.value;
  error.value = '';
  notice.value = '';
  try {
    const next = await api(`/admin/orders/${record.id}/acceptance-proof?version=${record.version}`, {
      method: 'POST', body: file, signal: AbortSignal.timeout(45_000),
    });
    applyRecord({ ...record, ...next });
    notice.value = '接单截图已上传。';
    await Promise.all([load(table.value.page), loadMessages()]);
  } catch (failure) { await refreshOrderAfterConflict(record, failure); }
  finally { uploading.value = false; }
}

async function loadMessages(before = 0) {
  const order = selected.value?.id;
  if (!order) return;
  const attempt = ++pendingMessages;
  try {
    const result = await api(`/admin/orders/${order}/messages?before=${before}`);
    if (attempt !== pendingMessages || selected.value?.id !== order) return;
    messages.value = before ? [...result.items, ...messages.value] : result.items;
    moreMessages.value = result.more;
  } catch (failure) {
    if (attempt === pendingMessages) error.value = failure.message;
  }
}

async function sendMessage() {
  const order = selected.value?.id;
  const body = messageBody.value.trim();
  if (!order || !body || messageBusy.value) return;
  messageBusy.value = true;
  error.value = '';
  try {
    const sent = await api(`/admin/orders/${order}/messages`, { method: 'POST', body: { body } });
    if (selected.value?.id !== order) return;
    if (!messages.value.some(item => item.id === sent.id)) messages.value = [...messages.value, sent];
    messageBody.value = '';
  } catch (failure) { error.value = failure.message; }
  finally { messageBusy.value = false; }
}
</script>

<template>
  <section class="admin-operations" :aria-label="ordersMode ? '订单管理' : '售后反馈'">
    <p v-if="error" class="feedback error" role="alert">{{ error }}</p>
    <div class="admin-operations-grid" :class="{ 'admin-orders-grid': ordersMode }">
      <div class="reading-panel admin-record-list">
        <div class="admin-record-heading">
          <h2>{{ ordersMode ? '店铺订单' : '收到的反馈' }}</h2>
          <div class="admin-order-list-actions">
            <button v-if="ordersMode" type="button" class="button button-quiet" @click="emit('payment-settings')">收款设置</button>
            <button type="button" class="icon-button" aria-label="刷新列表" :disabled="listBusy" @click="load(requestedPage)"><RefreshCw :size="17" /></button>
          </div>
        </div>
        <p v-if="newOrderNotice" class="feedback success" role="status">{{ newOrderNotice }}</p>
        <div v-if="ordersMode" class="admin-order-filters" role="group" aria-label="按状态筛选">
          <button v-for="(label, key) in orderFilters" :key="key" type="button" :aria-pressed="status === key" :disabled="detailBusy || uploading" @click="changeFilter(key)">{{ label }}</button>
        </div>
        <label v-else class="field"><span>状态筛选</span><select v-model="status" @change="changeFilter()"><option value="">全部</option><option v-for="(label, id) in states" :key="id" :value="id">{{ label }}</option></select></label>
        <div v-if="listError" class="admin-list-error">
          <p class="feedback error" role="alert">{{ ordersMode ? '订单列表加载失败。' : '反馈列表加载失败。' }}{{ listError }}{{ table.items.length ? ' 下方为上次加载的数据。' : '' }}</p>
          <button type="button" class="button button-secondary" :disabled="listBusy" @click="load(requestedPage)">{{ listBusy ? '正在重试…' : '重新加载列表' }}</button>
        </div>
        <p v-else-if="!listLoaded" class="admin-empty" role="status">正在读取…</p>
        <p v-else-if="!table.items.length" class="admin-empty">{{ ordersMode ? '暂无订单' : '暂无反馈' }}</p>
        <div v-if="table.items.length" :class="{ 'admin-record-queue': ordersMode }">
          <button v-for="record in table.items" :key="record.id" type="button" class="admin-record-row" :aria-pressed="selected?.id === record.id" @click="select(record, ordersMode)">
            <span><strong>{{ ordersMode ? record.serviceTitle : record.body }}</strong><small>{{ ordersMode ? `${shortOrderNumber(record.id)} · ` : '' }}{{ date.format(new Date(record.createdAt)) }}</small></span>
            <span v-if="ordersMode" class="admin-row-meta"><strong>¥{{ formatPrice(record.totalCents) }}</strong><span class="status-tag" :data-status="record.paymentStatus === 'submitted' ? 'review' : record.status">{{ orderStatusLabel(record) }}</span></span>
            <span v-else class="status-tag">{{ states[record.status] }}</span><ChevronRight :size="15" />
          </button>
        </div>
        <div v-if="table.page > 1 || table.more" class="admin-paging">
          <button type="button" class="button button-quiet" :disabled="table.page === 1 || listBusy" @click="load(table.page - 1)">上一页</button>
          <span>第 {{ table.page }} 页</span>
          <button type="button" class="button button-quiet" :disabled="!table.more || listBusy" @click="load(table.page + 1)">下一页</button>
        </div>
      </div>

      <div v-if="selected" :id="ordersMode ? 'admin-selected-order' : undefined" class="admin-record-detail">
        <AdminOrderWorkflow v-if="ordersMode" :record="selected" :members="members" :busy="detailBusy" :uploading="uploading" :notice="notice" @act="updateOrder" @upload="uploadAcceptance" />
        <form v-else class="reading-panel" @submit.prevent="saveRecord">
          <header class="admin-record-heading"><h2>反馈详情</h2><small>{{ shortOrderNumber(selected.id) }}</small></header>
          <p class="long-text">{{ selected.body }}</p><p v-if="selected.orderId" class="admin-empty">关联订单 {{ shortOrderNumber(selected.orderId) }}</p>
          <label class="field"><span>处理状态</span><select v-model="editStatus" :disabled="detailBusy"><option v-for="value in Object.keys(states)" :key="value" :value="value">{{ states[value] }}</option></select></label>
          <label class="field"><span>给买家的回复</span><textarea v-model="reply" rows="3" maxlength="800" :disabled="detailBusy" /></label>
          <p v-if="notice" class="feedback success" role="status">{{ notice }}</p>
          <button type="submit" class="button button-primary" :disabled="detailBusy">保存处理结果</button>
        </form>

        <section v-if="ordersMode" class="reading-panel">
          <div class="admin-record-heading"><h2>订单会话与处理记录</h2><button type="button" class="icon-button" aria-label="刷新订单会话" @click="loadMessages()"><RefreshCw :size="17" /></button></div>
          <button v-if="moreMessages" type="button" class="button button-quiet small-button" @click="loadMessages(messages[0].id)">查看更多历史消息</button>
          <ol class="conversation-list">
            <li v-for="item in messages" :key="item.id" :data-sender="item.sender"><small>{{ { customer: '买家', staff: '俱乐部', system: '订单通知' }[item.sender] }} · {{ date.format(new Date(item.createdAt)) }}</small><p>{{ item.body }}</p></li>
          </ol>
          <form class="conversation-form" @submit.prevent="sendMessage">
            <label class="field"><span>回复买家</span><textarea v-model="messageBody" rows="2" maxlength="800" :disabled="messageBusy" required /></label>
            <button type="submit" class="button button-secondary" :disabled="messageBusy || !messageBody.trim()">发送消息</button>
          </form>
        </section>
      </div>
      <p v-else class="reading-panel admin-empty">选择{{ ordersMode ? '一笔订单' : '一条反馈' }}查看和处理。</p>
    </div>
  </section>
</template>
