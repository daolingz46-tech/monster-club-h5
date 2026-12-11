<script setup>
import { onUnmounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { content } from '../content/store.js';
import { api, backendEnabled } from '../backend.js';
import { signIn } from '../account.js';
import { assetUrl } from '../shop.js';
import EntryTopBar from '../components/EntryTopBar.vue';

const router = useRouter();
const route = useRoute();
const phone = ref('');
const code = ref('');
const agreed = ref(false);
const message = ref('');
const loading = ref(false);
const remaining = ref(0);
let countdown;

async function sendCode() {
  if (loading.value || remaining.value) return;
  if (!/^1\d{10}$/.test(phone.value)) { message.value = '请输入正确的手机号'; return; }
  if (!backendEnabled) { message.value = '短信服务待接入。'; return; }
  loading.value = true;
  try {
    const result = await api('/auth/otp', { method: 'POST', body: { phone: phone.value } });
    message.value = result.developmentCode ? `本机测试验证码 ${result.developmentCode}` : '验证码已发送。';
    remaining.value = result.cooldown;
    clearInterval(countdown);
    countdown = setInterval(() => { if (--remaining.value <= 0) clearInterval(countdown); }, 1000);
  } catch (error) { message.value = error.message; }
  finally { loading.value = false; }
}

onUnmounted(() => clearInterval(countdown));

async function submit() {
  if (loading.value) return;
  if (!agreed.value) { message.value = '请阅读并同意用户协议和隐私保护政策'; return; }
  if (!/^1\d{10}$/.test(phone.value)) { message.value = '请输入正确的手机号'; return; }
  if (!/^\d{6}$/.test(code.value)) { message.value = '请输入六位短信验证码'; return; }
  if (!backendEnabled) { message.value = '账号服务待接入。'; return; }
  loading.value = true;
  try {
    await signIn({ phone: phone.value, code: code.value, agreed: agreed.value });
    const next = route.query.next;
    await router.replace(typeof next === 'string' && /^\/(?![\/\\])/.test(next) ? next : { name: 'profile' });
  } catch (error) { message.value = error.message; }
  finally { loading.value = false; }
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
        <label class="field"><span>手机号码</span><input v-model.trim="phone" inputmode="tel" maxlength="11" autocomplete="tel-national" placeholder="请输入手机号" /></label>
        <div class="reference-login-code"><label class="field"><span>验证码</span><input v-model.trim="code" inputmode="numeric" maxlength="6" autocomplete="one-time-code" placeholder="请输入短信验证码" /></label><button class="button button-secondary" type="button" :disabled="loading || remaining > 0" @click="sendCode">{{ remaining ? `${remaining} 秒后重发` : '获取验证码' }}</button></div>
        <div class="reference-entry-consent"><label><input v-model="agreed" type="checkbox" class="reference-entry-check" />我已阅读并同意</label><RouterLink :to="{ name: 'policy', params: { kind: 'agreement' }, query: { from: 'login', next: route.query.next } }">{{ content.entry.agreement.title }}</RouterLink><span>和</span><RouterLink :to="{ name: 'policy', params: { kind: 'privacy' }, query: { from: 'login', next: route.query.next } }">{{ content.entry.privacy.title }}</RouterLink></div>
        <button class="reference-entry-button" type="submit" :disabled="loading">登录</button>
        <p v-if="message" class="reference-login-message" role="status">{{ message }}</p>
      </form>
    </main>
  </div>
</template>
