<script setup>
import { computed, onMounted, onUnmounted, ref } from 'vue';
import { ChevronRight, RefreshCw } from '@lucide/vue';
import { api } from '../backend.js';
import { feedbackStatuses, nextOrderStatuses, orderStatuses } from '../commerce.js';
import { content } from '../content/store.js';
import { formatPrice } from '../shop.js';

const props = defineProps({ mode: { type: String, required: true } });
const ordersMode = props.mode === 'orders';
const states = ordersMode ? orderStatuses : feedbackStatuses;
const status = ref('');
const table = ref({ items: [], page: 1, more: false });
const selected = ref(null);
const editStatus = ref('');
const editAssignee = ref('');
const reply = ref('');
const messageBody = ref('');
const messages = ref([]);
const moreMessages = ref(false);
const listBusy = ref(false);
const detailBusy = ref(false);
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
const orderChoices = computed(() => selected.value ? [selected.value.status, ...(nextOrderStatuses[selected.value.status] ?? [])] : []);

async function load(page = 1, automatic = false) {
  const attempt = ++pendingList;
  requestedPage = page;
  listBusy.value = true;
  try {
    const result = await api(`/admin/${props.mode}?` + new URLSearchParams({ status: status.value, page }));
    if (attempt !== pendingList) return;
    const previous = table.value.items[0];
    const newest = result.items[0];
    if (ordersMode && automatic && listLoaded.value && page === 1 && newest?.status === 'pending' && newest.id !== previous?.id && (!previous || newest.createdAt >= previous.createdAt)) {
      newOrderNotice.value = `收到新订单 ${newest.id.slice(0, 8).toUpperCase()}，待接单。`;
    }
    table.value = result;
    listLoaded.value = true;
    listError.value = '';
  } catch (failure) {
    if (attempt === pendingList) listError.value = failure.message;
  } finally {
    if (attempt === pendingList) listBusy.value = false;
  }
}

function changeFilter() {
  table.value = { items: [], page: 1, more: false };
  listLoaded.value = false;
  listError.value = '';
  newOrderNotice.value = '';
  load();
}

function refreshOrders() {
  if (document.visibilityState === 'visible' && !listBusy.value && !detailBusy.value && navigator.onLine !== false) load(table.value.page, true);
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
  editAssignee.value = record.assigneeId ?? '';
  reply.value = record.reply ?? '';
}

async function select(record) {
  if (detailBusy.value || messageBusy.value) return;
  error.value = '';
  notice.value = '';
  newOrderNotice.value = '';
  messageBody.value = '';
  messages.value = [];
  moreMessages.value = false;
  pendingMessages++;
  applyRecord(record);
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
      method: 'PATCH', body: { version: record.version, status: editStatus.value, ...(ordersMode ? { assigneeId: editAssignee.value } : { reply: reply.value }) },
    });
    applyRecord({ ...record, ...next });
    notice.value = ordersMode ? '订单已更新。' : '反馈处理已保存。';
    await load(table.value.page);
    if (ordersMode) await loadMessages();
  } catch (failure) { error.value = failure.message; }
  finally { detailBusy.value = false; }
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
    <div class="admin-operations-grid">
      <div class="reading-panel admin-record-list">
        <div class="admin-record-heading">
          <h2>{{ ordersMode ? '店铺订单' : '收到的反馈' }}</h2>
          <button type="button" class="icon-button" aria-label="刷新列表" :disabled="listBusy" @click="load(requestedPage)"><RefreshCw :size="17" /></button>
        </div>
        <p v-if="newOrderNotice" class="feedback success" role="status">{{ newOrderNotice }}</p>
        <label class="field"><span>状态筛选</span><select v-model="status" @change="changeFilter"><option value="">全部</option><option v-for="(label, id) in states" :key="id" :value="id">{{ label }}</option></select></label>
        <div v-if="listError" class="admin-list-error">
          <p class="feedback error" role="alert">{{ ordersMode ? '订单列表加载失败。' : '反馈列表加载失败。' }}{{ listError }}{{ table.items.length ? ' 下方为上次加载的数据。' : '' }}</p>
          <button type="button" class="button button-secondary" :disabled="listBusy" @click="load(requestedPage)">{{ listBusy ? '正在重试…' : '重新加载列表' }}</button>
        </div>
        <p v-else-if="!listLoaded" class="admin-empty" role="status">正在读取…</p>
        <p v-else-if="!table.items.length" class="admin-empty">{{ ordersMode ? '暂无订单' : '暂无反馈' }}</p>
        <button v-for="record in table.items" :key="record.id" type="button" class="admin-record-row" :aria-pressed="selected?.id === record.id" @click="select(record)">
          <span><strong>{{ ordersMode ? record.serviceTitle : record.body }}</strong><small>{{ date.format(new Date(record.createdAt)) }}</small></span>
          <span class="status-tag">{{ states[record.status] }}</span><ChevronRight :size="15" />
        </button>
        <div v-if="table.page > 1 || table.more" class="admin-paging">
          <button type="button" class="button button-quiet" :disabled="table.page === 1 || listBusy" @click="load(table.page - 1)">上一页</button>
          <span>第 {{ table.page }} 页</span>
          <button type="button" class="button button-quiet" :disabled="!table.more || listBusy" @click="load(table.page + 1)">下一页</button>
        </div>
      </div>

      <div v-if="selected" class="admin-record-detail">
        <form class="reading-panel" @submit.prevent="saveRecord">
          <header class="admin-record-heading"><h2>{{ ordersMode ? selected.serviceTitle : '反馈详情' }}</h2><small>{{ selected.id.slice(0, 8).toUpperCase() }}</small></header>
          <dl v-if="ordersMode" class="admin-facts">
            <div><dt>规格与数量</dt><dd>{{ selected.planName }} × {{ selected.quantity }}</dd></div>
            <div><dt>订单金额</dt><dd>¥{{ formatPrice(selected.totalCents) }}</dd></div>
            <div v-if="selected.buyerPhone"><dt>买家手机号</dt><dd>{{ selected.buyerPhone }}</dd></div>
            <div v-if="selected.gameId"><dt>游戏编号</dt><dd>{{ selected.gameId }}</dd></div>
            <div v-if="selected.platform"><dt>区服</dt><dd>{{ selected.platform }}</dd></div>
            <div v-if="selected.preferredMember"><dt>意向打手</dt><dd>{{ selected.preferredMember }}</dd></div>
            <div v-if="selected.addons.length"><dt>附加服务</dt><dd>{{ selected.addons.map(item => item.name).join('、') }}</dd></div>
            <div v-if="selected.note"><dt>备注</dt><dd>{{ selected.note }}</dd></div>
          </dl>
          <template v-else><p class="long-text">{{ selected.body }}</p><p v-if="selected.orderId" class="admin-empty">关联订单 {{ selected.orderId.slice(0, 8).toUpperCase() }}</p></template>
          <label class="field"><span>处理状态</span><select v-model="editStatus" :disabled="detailBusy"><option v-for="value in ordersMode ? orderChoices : Object.keys(states)" :key="value" :value="value">{{ states[value] }}</option></select></label>
          <label v-if="ordersMode" class="field"><span>派单打手</span><select v-model="editAssignee" :disabled="detailBusy || ['completed', 'cancelled'].includes(selected.status)"><option value="">未分配</option><option v-if="selected.assigneeId && !members.some(member => member.id === selected.assigneeId)" :value="selected.assigneeId">{{ selected.assignee }}</option><option v-for="member in members" :key="member.id" :value="member.id">{{ member.name }}</option></select></label>
          <label v-else class="field"><span>给买家的回复</span><textarea v-model="reply" rows="3" maxlength="800" :disabled="detailBusy" /></label>
          <p v-if="notice" class="feedback success" role="status">{{ notice }}</p>
          <button type="submit" class="button button-primary" :disabled="detailBusy">{{ ordersMode ? '保存订单' : '保存处理结果' }}</button>
        </form>

        <section v-if="ordersMode" class="reading-panel">
          <div class="admin-record-heading"><h2>订单会话</h2><button type="button" class="icon-button" aria-label="刷新订单会话" @click="loadMessages()"><RefreshCw :size="17" /></button></div>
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
