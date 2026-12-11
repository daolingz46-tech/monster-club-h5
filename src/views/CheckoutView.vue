<script setup>
import { computed, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ArrowLeft, ArrowRight, Minus, Plus } from '@lucide/vue';
import { content, refreshPublishedContent } from '../content/store.js';
import { createOrder } from '../orders.js';
import { backendEnabled } from '../backend.js';
import { account } from '../account.js';
import { memberCanServe } from '../commerce.js';
import { assetUrl, formatPrice } from '../shop.js';
import EmptyState from '../components/EmptyState.vue';
import EntryTopBar from '../components/EntryTopBar.vue';

const route = useRoute();
const router = useRouter();
const quantity = ref(1);
const memberId = ref('');
const addonIds = ref([]);
const note = ref('');
const gameId = ref('');
const platform = ref('');
const saving = ref(false);
const error = ref('');
let requestId;
const service = computed(() => content.value.services.find(item => item.enabled && item.id === route.params.id));
const plan = computed(() => service.value?.plans.find(item => item.id === route.query.plan) ?? service.value?.plans[0]);
const eligibleMembers = computed(() => content.value.members.filter(member => memberCanServe(member, service.value, content.value.theme.style)));
const preferredMember = computed(() => eligibleMembers.value.find(member => member.id === memberId.value));
const addons = computed(() => service.value?.addons.filter(addon => addonIds.value.includes(addon.id)) ?? []);
const total = computed(() => (plan.value?.priceCents ?? 0) * quantity.value + addons.value.reduce((sum, addon) => sum + addon.priceCents, 0));
const reference = computed(() => content.value.theme.style === 'reference');
const showOrderFields = computed(() => reference.value || backendEnabled);
const needsLogin = computed(() => backendEnabled && content.value.checkout.requireLogin && !account.value);

watch(() => [route.params.id, route.query.plan, quantity.value, memberId.value, addonIds.value.join(','), note.value, gameId.value, platform.value], () => { requestId = undefined; });

watch(() => route.params.id, () => {
  quantity.value = 1;
  addonIds.value = [];
  memberId.value = '';
  note.value = '';
  gameId.value = '';
  platform.value = '';
  error.value = '';
});

async function submitOrder() {
  if (saving.value || !service.value || !plan.value || !content.value.checkout.enabled || needsLogin.value) return;
  saving.value = true;
  error.value = '';
  try {
    requestId ??= crypto.randomUUID();
    const order = await createOrder({
      requestId,
      service: service.value,
      plan: plan.value,
      quantity: quantity.value,
      note: note.value.trim(),
      gameId: gameId.value.trim(),
      platform: platform.value,
      preferredMember: preferredMember.value,
      addons: addons.value,
    });
    await router.replace({ name: 'orders', query: { created: order.id } });
  } catch (failure) {
    error.value = backendEnabled ? failure.message : '浏览器未能保存订单。请检查本地存储设置后重试。';
    if (['product_changed', 'price_changed', 'orders_closed'].includes(failure.code)) await refreshPublishedContent().catch(() => {});
  } finally {
    saving.value = false;
  }
}

function returnToService() {
  if (service.value) router.push({ name: 'service', params: { id: service.value.id }, query: { plan: plan.value?.id } });
  else router.push({ name: 'services' });
}
</script>

<template>
  <div class="page-stack checkout-page" :class="{ 'reference-checkout': reference }">
    <EntryTopBar v-if="reference" title="确认订单" @back="returnToService" />
    <RouterLink v-else-if="service" :to="{ name: 'service', params: { id: service.id }, query: { plan: plan?.id } }" class="back-link"><ArrowLeft :size="17" /> 服务详情</RouterLink>
    <EmptyState v-if="!service || !plan" title="当前服务不可预订"><RouterLink :to="{ name: 'services' }" class="button button-primary">返回服务目录</RouterLink></EmptyState>
    <EmptyState v-else-if="!content.checkout.enabled" title="俱乐部暂时暂停接单" />
    <EmptyState v-else-if="needsLogin" title="请先登录后下单"><RouterLink :to="{ name: 'login', query: { next: route.fullPath } }" class="button button-primary">去登录</RouterLink></EmptyState>

    <template v-else>
      <header v-if="!reference" class="page-heading"><h1>确认预订</h1><p v-if="!backendEnabled">演示预订，订单保存在当前浏览器。</p></header>
      <h1 v-else class="sr-only">确认订单</h1>
      <form class="checkout-grid" @submit.prevent="submitOrder">
        <div class="checkout-fields">
          <section class="reading-panel checkout-selection">
            <img v-if="reference && service.image" class="reference-cart-image" :src="assetUrl(service.image)" alt="" />
            <div class="checkout-selection-copy"><h2>{{ service.title }}</h2><p v-if="!reference || plan.name !== service.title">{{ plan.name }}<template v-if="plan.duration"> · {{ plan.duration }}</template></p><span v-if="reference" class="reference-cart-price">￥{{ (plan.priceCents / 100).toFixed(2) }}</span></div>
            <div class="quantity-control" aria-label="预订数量">
              <button type="button" class="icon-button" aria-label="减少数量" :disabled="quantity === 1" @click="quantity--"><Minus :size="17" /></button>
              <output aria-live="polite">{{ quantity }}</output>
              <button type="button" class="icon-button" aria-label="增加数量" :disabled="quantity === 20" @click="quantity++"><Plus :size="17" /></button>
            </div>
          </section>

          <section v-if="service.addons.length" class="reading-panel">
            <h2>附加服务</h2>
            <fieldset class="choice-list compact-choices">
              <legend class="sr-only">选择附加服务</legend>
              <label v-for="option in service.addons" :key="option.id" class="choice-card">
                <input v-model="addonIds" type="checkbox" :value="option.id" />
                <strong>{{ option.name }}</strong>
                <span class="addon-price">+ ¥{{ formatPrice(option.priceCents) }}</span>
              </label>
            </fieldset>
          </section>

          <section class="reading-panel booking-fields">
            <label v-if="showOrderFields" class="field"><span>{{ content.checkout.gameIdLabel }}</span><input v-model.trim="gameId" :placeholder="content.checkout.gameIdPlaceholder" inputmode="numeric" maxlength="40" :required="reference" /></label>
            <label v-if="showOrderFields && service.platforms.length" class="field"><span>{{ content.checkout.platformLabel }}</span><select v-model="platform" required><option disabled value="">请选择游戏区服</option><option v-for="item in service.platforms" :key="item" :value="item">{{ item }}</option></select></label>
            <label v-if="eligibleMembers.length || reference" class="field">
              <span>{{ reference ? '接单打手' : '意向队友' }}</span>
              <select v-model="memberId"><option value="">{{ reference ? '随机分配' : '由俱乐部安排' }}</option><option v-for="member in eligibleMembers" :key="member.id" :value="member.id">{{ member.name }} · {{ member.role }}</option></select>
            </label>
            <label class="field"><span>{{ showOrderFields ? content.checkout.noteLabel : '订单备注' }}</span><textarea v-model="note" rows="3" maxlength="240" :placeholder="showOrderFields ? content.checkout.notePlaceholder : '可填写你想预约的时间、地图或玩法'" /></label>
          </section>
          <section v-if="showOrderFields && content.checkout.notice" class="reading-panel" :class="{ 'reference-order-notice': reference }">
            <h2>下单须知</h2><p>{{ content.checkout.notice }}</p>
          </section>
        </div>

        <aside class="booking-panel checkout-total">
          <h2>订单金额</h2>
          <dl class="checkout-lines">
            <div><dt>{{ plan.name }} × {{ quantity }}</dt><dd>¥{{ formatPrice(plan.priceCents * quantity) }}</dd></div>
            <div v-for="addon in addons" :key="addon.id"><dt>{{ addon.name }}</dt><dd>¥{{ formatPrice(addon.priceCents) }}</dd></div>
            <div class="total-line"><dt>合计</dt><dd class="price"><small>¥</small>{{ formatPrice(total) }}</dd></div>
          </dl>
          <p v-if="error" class="feedback error" role="alert">{{ error }}</p>
          <button type="submit" class="button button-primary" :disabled="saving">{{ reference || backendEnabled ? '提交订单' : '提交演示订单' }} <ArrowRight v-if="!reference" :size="17" /></button>
          <p v-if="reference" class="reference-order-demo">{{ backendEnabled ? '提交后由俱乐部接单' : '本地演示订单' }}</p>
        </aside>
      </form>
    </template>
  </div>
</template>
