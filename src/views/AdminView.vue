<script setup>
import { nextTick, onMounted, ref, shallowRef } from 'vue';
import { ArrowUpRight, ClipboardList, CreditCard, ImageIcon, LogOut, MessageSquare, Package, PanelsTopLeft, Shield } from '@lucide/vue';
import { api, backendEnabled } from '../backend.js';
import AdminOperations from './AdminOperations.vue';

const ContentEditor = shallowRef();
const editorError = ref(false);
const session = ref(null);
const tab = ref('orders');
const editorSection = ref('home');
const username = ref('');
const password = ref('');
const setupToken = ref('');
const currentPassword = ref('');
const nextPassword = ref('');
const error = ref('');
const notice = ref('');
const busy = ref(false);
const tabs = [
  { id: 'orders', label: '订单管理', icon: ClipboardList },
  { id: 'content', label: '编辑店铺', icon: PanelsTopLeft },
  { id: 'feedback', label: '售后反馈', icon: MessageSquare },
  { id: 'security', label: '账号设置', icon: Shield },
];
const quickEdits = [
  { id: 'home', label: '换首页图片', icon: ImageIcon },
  { id: 'services', label: '改商品与价格', icon: Package },
  { id: 'checkout', label: '设置收款码', icon: CreditCard },
];

async function loadSession() {
  if (!backendEnabled || busy.value) return;
  busy.value = true;
  error.value = '';
  try { session.value = await api('/admin/session'); }
  catch (failure) { error.value = failure.message; }
  finally { busy.value = false; }
}

onMounted(loadSession);

async function authenticate() {
  if (busy.value) return;
  busy.value = true;
  error.value = '';
  try {
    const result = await api(session.value.needsSetup ? '/admin/setup' : '/admin/login', {
      method: 'POST', body: { username: username.value.trim(), password: password.value, setupToken: setupToken.value },
    });
    session.value = { ...session.value, needsSetup: false, admin: result.admin };
    tab.value = 'orders';
    password.value = '';
    setupToken.value = '';
  } catch (failure) { error.value = failure.message; }
  finally { busy.value = false; }
}

async function openEditor(section) {
  editorSection.value = section;
  tab.value = 'content';
  if (!ContentEditor.value) {
    editorError.value = false;
    try {
      const editor = await import('./ContentEditor.vue');
      if (!session.value?.admin) return;
      ContentEditor.value = editor.default;
    } catch {
      editorError.value = true;
      return;
    }
  }
  await nextTick();
  if (tab.value === 'content') document.getElementById('editor-' + section)?.scrollIntoView({ block: 'start' });
}

async function logout() {
  if (busy.value) return;
  busy.value = true;
  error.value = '';
  try {
    await api('/admin/logout', { method: 'POST' });
    session.value = { ...session.value, admin: null };
    ContentEditor.value = undefined;
    notice.value = '';
  } catch (failure) { error.value = failure.message; }
  finally { busy.value = false; }
}

async function changePassword() {
  if (busy.value) return;
  busy.value = true;
  error.value = '';
  notice.value = '';
  try {
    await api('/admin/password', { method: 'POST', body: { currentPassword: currentPassword.value, password: nextPassword.value } });
    currentPassword.value = '';
    nextPassword.value = '';
    notice.value = '密码已更新，其他后台会话已退出。';
  } catch (failure) { error.value = failure.message; }
  finally { busy.value = false; }
}
</script>

<template>
  <div class="admin-page page-stack">
    <header class="admin-heading">
      <div><p v-if="session?.admin" class="admin-operator">{{ session.admin.username }}</p><h1>店铺管理后台</h1></div>
      <div class="admin-heading-actions">
        <RouterLink :to="{ name: 'home' }" target="_blank" rel="noopener" class="button button-quiet">打开店铺 <ArrowUpRight :size="16" /></RouterLink>
        <button v-if="session?.admin" type="button" class="button button-quiet" :disabled="busy" @click="logout"><LogOut :size="17" /> 退出后台</button>
      </div>
    </header>
    <p v-if="error" class="feedback error" role="alert">{{ error }}</p>

    <div v-if="!backendEnabled" class="reading-panel admin-login"><h2>静态演示</h2><p>后台管理入口位于店铺服务的运行地址。</p><RouterLink :to="{ name: 'editor' }" class="button button-primary">编辑本地预览</RouterLink></div>
    <div v-else-if="!session" class="reading-panel admin-login">
      <p>{{ busy ? '正在连接后台…' : '后台连接中断。' }}</p>
      <button v-if="!busy" class="button button-secondary" type="button" @click="loadSession">重新连接</button>
    </div>
    <form v-else-if="!session.admin" class="reading-panel admin-login" @submit.prevent="authenticate">
      <h2>{{ session.needsSetup ? '创建管理员' : '管理员登录' }}</h2>
      <label class="field"><span>管理员用户名</span><input v-model="username" type="text" autocomplete="username" maxlength="40" required /></label>
      <label class="field"><span>管理员密码</span><input v-model="password" type="password" :autocomplete="session.needsSetup ? 'new-password' : 'current-password'" :minlength="session.needsSetup ? 12 : undefined" maxlength="128" required /></label>
      <label v-if="session.needsSetup && session.setupNeedsToken" class="field"><span>部署初始化令牌</span><input v-model="setupToken" type="password" autocomplete="off" required /></label>
      <button type="submit" class="button button-primary" :disabled="busy">{{ session.needsSetup ? '创建并登录' : '登录后台' }}</button>
    </form>

    <template v-else>
      <nav class="admin-tabs" aria-label="后台功能">
        <button v-for="item in tabs" :key="item.id" type="button" :aria-pressed="tab === item.id" @click="item.id === 'content' ? openEditor(editorSection) : tab = item.id"><component :is="item.icon" :size="17" />{{ item.label }}</button>
      </nav>
      <div v-if="tab === 'orders'" class="admin-quick-edits" aria-label="常用店铺设置">
        <button v-for="item in quickEdits" :key="item.id" type="button" class="button button-secondary" @click="openEditor(item.id)"><component :is="item.icon" :size="17" />{{ item.label }}</button>
      </div>
      <component :is="ContentEditor" v-if="ContentEditor" v-show="tab === 'content'" managed :section="editorSection" @section-change="editorSection = $event" />
      <div v-else-if="tab === 'content'" class="reading-panel" role="status">
        <template v-if="editorError">编辑页面加载失败，请刷新后重试。<button class="button button-secondary" type="button" @click="$router.go(0)">刷新页面</button></template>
        <template v-else>正在打开编辑页面…</template>
      </div>
      <AdminOperations v-if="tab === 'orders' || tab === 'feedback'" :key="tab" :mode="tab" @payment-settings="openEditor('checkout')" />
      <form v-if="tab === 'security'" class="reading-panel admin-login" @submit.prevent="changePassword">
        <h2>修改管理员密码</h2>
        <label class="field"><span>原密码</span><input v-model="currentPassword" type="password" maxlength="128" autocomplete="current-password" required /></label>
        <label class="field"><span>新密码</span><input v-model="nextPassword" type="password" minlength="12" maxlength="128" autocomplete="new-password" required /></label>
        <p v-if="notice" class="feedback success" role="status">{{ notice }}</p>
        <button type="submit" class="button button-primary" :disabled="busy">更新密码</button>
      </form>
    </template>
  </div>
</template>
