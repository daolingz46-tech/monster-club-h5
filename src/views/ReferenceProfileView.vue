<script setup>
import { inject, ref } from 'vue';
import { CheckCircle2, ClipboardList, CreditCard, Headphones, Headset, Hourglass, RotateCcw, ShieldAlert, UsersRound } from '@lucide/vue';
import { content } from '../content/store.js';
import { backendEnabled } from '../backend.js';
import { account, signOut } from '../account.js';
import { clearOrders } from '../orders.js';

const openSupport = inject('openSupport');
const logoutError = ref('');
const steps = backendEnabled ? [
  { label: '待接单', status: 'pending', icon: ClipboardList },
  { label: '已接单', status: 'accepted', icon: Hourglass },
  { label: '服务中', status: 'serving', icon: Headphones },
  { label: '已结单', status: 'completed', icon: CheckCircle2 },
  { label: '已取消', status: 'cancelled', icon: RotateCcw },
] : [
  { label: '待付款', status: 'unpaid', icon: CreditCard },
  { label: '待接单', status: 'pending', icon: ClipboardList },
  { label: '服务中', status: 'serving', icon: Headphones },
  { label: '待结单', status: 'finishing', icon: Hourglass },
  { label: '退款', status: 'refunding', icon: RotateCcw },
];

async function logout() {
  try { await signOut(); clearOrders(); }
  catch (error) { logoutError.value = error.message; }
}
</script>

<template>
  <div class="reference-home reference-account">
    <h1 class="sr-only">我的</h1>
    <header class="reference-account-heading">
      <button class="reference-account-help" type="button" aria-label="联系客服" @click="openSupport"><Headset :size="18" /></button>
      <div v-if="account" class="reference-account-sign-in"><span class="reference-account-avatar" /><strong>{{ account.phone }}</strong><small>已登录</small></div>
      <RouterLink v-else :to="{ name: 'login' }" class="reference-account-sign-in"><span class="reference-account-avatar" /><strong>立即登录</strong><small>用户ID: 未登陆</small></RouterLink>
      <span class="reference-account-role">老板</span>
    </header>
    <div class="reference-account-main">
      <section class="reference-account-orders" aria-labelledby="orders-title">
        <div class="reference-account-order-heading"><h2 id="orders-title">我的订单</h2><RouterLink :to="{ name: 'orders' }">全部</RouterLink></div>
        <div class="reference-account-order-steps">
          <RouterLink v-for="step in steps" :key="step.status" :to="{ name: 'orders', query: { status: step.status } }"><component :is="step.icon" :size="24" :stroke-width="1.65" />{{ step.label }}</RouterLink>
        </div>
      </section>
      <div class="reference-account-quick" :class="{ 'account-quick-single': backendEnabled }">
        <div v-if="!backendEnabled" class="reference-account-balance"><small>我的余额</small><strong>0</strong></div>
        <button type="button" class="reference-account-support" @click="openSupport"><small>实时在线</small><strong>联系客服</strong></button>
      </div>
      <section class="reference-account-tools"><h2>更多功能</h2><div>
        <RouterLink :to="{ name: 'feedback' }"><ShieldAlert :size="24" />订单投诉</RouterLink>
        <a v-if="content.club.recruitment.url" :href="content.club.recruitment.url" target="_blank" rel="noopener noreferrer"><UsersRound :size="24" />{{ content.club.recruitment.label }}</a>
        <RouterLink v-else :to="{ name: 'members' }"><UsersRound :size="24" />{{ content.club.recruitment.label }}</RouterLink>
      </div></section>
      <p v-if="content.club.versionText" class="reference-account-version">{{ content.club.versionText }}</p>
      <RouterLink class="reference-account-editor" :to="{ name: backendEnabled ? 'admin' : 'editor' }">{{ backendEnabled ? '店铺管理后台' : '店铺内容编辑' }}</RouterLink>
      <button v-if="account" type="button" class="button button-quiet" @click="logout">退出账号</button>
      <p v-if="logoutError" class="feedback error" role="alert">{{ logoutError }}</p>
    </div>
  </div>
</template>
