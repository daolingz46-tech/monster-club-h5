<script setup>
import { ref } from 'vue';
import { useRouter } from 'vue-router';
import { content } from '../content/store.js';
import { assetUrl } from '../shop.js';
import EntryTopBar from '../components/EntryTopBar.vue';

const router = useRouter();
const phone = ref('');
const code = ref('');
const agreed = ref(false);
const message = ref('');

function sendCode() {
  message.value = /^\d{11}$/.test(phone.value) ? '短信服务待接入。' : '请输入正确的手机号';
}

function submit() {
  if (!agreed.value) message.value = '请阅读并同意用户协议和隐私保护政策';
  else if (!/^\d{11}$/.test(phone.value)) message.value = '请输入正确的手机号';
  else if (!code.value) message.value = '请输入短信验证码';
  else message.value = '账号服务待接入。';
}
</script>

<template>
  <div class="reference-entry-screen reference-login">
    <EntryTopBar title="登录" @back="router.push({ name: 'profile' })" />
    <section class="reference-entry-brand">
      <span v-if="content.club.logo" class="reference-entry-logo"><img :src="assetUrl(content.club.logo)" alt="" /></span>
      <p>{{ content.club.name }}</p>
    </section>
    <main class="reference-entry-main">
      <form class="reference-entry-card reference-login-form" @submit.prevent="submit">
        <label class="field"><span>手机号码</span><input v-model.trim="phone" inputmode="tel" maxlength="11" placeholder="请输入手机号" /></label>
        <div class="reference-login-code"><label class="field"><span>验证码</span><input v-model.trim="code" inputmode="numeric" maxlength="8" placeholder="请输入短信验证码" /></label><button class="button button-secondary" type="button" @click="sendCode">获取验证码</button></div>
        <div class="reference-entry-consent"><label><input v-model="agreed" type="checkbox" class="reference-entry-check" />我已阅读并同意</label><RouterLink :to="{ name: 'policy', params: { kind: 'agreement' }, query: { from: 'login' } }">用户协议</RouterLink><span>和</span><RouterLink :to="{ name: 'policy', params: { kind: 'privacy' }, query: { from: 'login' } }">隐私保护政策</RouterLink></div>
        <button class="reference-entry-button" type="submit">登录</button>
        <p v-if="message" class="reference-login-message" role="status">{{ message }}</p>
      </form>
    </main>
  </div>
</template>
