import { createApp } from 'vue';
import { createRouter, createWebHashHistory } from 'vue-router';
import App from './App.vue';
import EntryView from './views/EntryView.vue';
import HomeView from './views/HomeView.vue';
import { content, ensurePublishedContent, loadProjectContent, loadRemoteContent, watchPublishedContent } from './content/store.js';
import { entryAccepted } from './content/entry.js';
import { backendEnabled } from './backend.js';
import { loadAccount } from './account.js';
import './style.css';
import './reference.css';
import './admin.css';

function importedProduct(id) {
  if (typeof id !== 'string') return undefined;
  return content.value.services.find(service => service.enabled && (service.id === id || service.id === `goods-${id}`));
}

function originalGoodsRoute(to) {
  const service = importedProduct(to.query.id ?? to.query.goods_id);
  if (!service) return { name: 'services' };
  return { name: 'service', params: { id: service.id } };
}

function originalCheckoutRoute(to) {
  const service = importedProduct(to.query.goods_id);
  if (!service) return { name: 'services' };
  const plan = service.plans.find(option => option.id === to.query.spec_id) ?? (service.plans.length === 1 ? service.plans[0] : undefined);
  if (!plan) return { name: 'service', params: { id: service.id }, query: { choose: 'spec' } };
  return { name: 'checkout', params: { id: service.id }, query: { plan: plan.id } };
}

function originalMemberRoute(to) {
  const id = to.query.id;
  const member = typeof id === 'string' && content.value.members.find(item => item.id === id || item.id === `servant-${id}`);
  return member ? { name: 'member', params: { id: member.id } } : { name: 'members' };
}

const router = createRouter({
  history: createWebHashHistory(),
  routes: [
    { path: '/', alias: '/pages/index/index', name: 'home', component: HomeView },
    { path: '/pages/gate/gate', name: 'entry', component: EntryView, meta: { title: '年龄提示', standalone: true } },
    { path: '/policies/:kind(agreement|privacy)', name: 'policy', component: () => import('./views/PolicyView.vue'), meta: { title: '协议', standalone: true } },
    { path: '/login', alias: '/pages/login/login', name: 'login', component: () => import('./views/LoginView.vue'), meta: { title: '登录', standalone: true } },
    { path: '/services', alias: '/pages/index/index2', name: 'services', component: () => import('./views/ServicesView.vue'), meta: { title: '分类' } },
    { path: '/services/:id', name: 'service', component: () => import('./views/ServiceView.vue'), meta: { title: '服务详情', focusPage: true } },
    { path: '/pages/goods/goods', beforeEnter: originalGoodsRoute, component: HomeView },
    { path: '/checkout/:id', name: 'checkout', component: () => import('./views/CheckoutView.vue'), meta: { title: '确认预订', focusPage: true } },
    { path: '/pages/goods/payment', beforeEnter: originalCheckoutRoute, component: HomeView },
    { path: '/members', alias: '/pages/index/index3', name: 'members', component: () => import('./views/MembersView.vue'), meta: { title: '选人' } },
    { path: '/members/:id', name: 'member', component: () => import('./views/ReferenceMemberDetailView.vue'), meta: { title: '打手主页', focusPage: true } },
    { path: '/subPages/user/homePage', beforeEnter: originalMemberRoute, component: HomeView },
    { path: '/messages', alias: '/pages/index/index4', name: 'messages', component: () => import('./views/MessagesView.vue'), meta: { title: '消息' } },
    { path: '/updates/:id?', name: 'updates', component: () => import('./views/UpdatesView.vue'), meta: { title: '俱乐部动态' } },
    { path: '/orders', name: 'orders', component: () => import('./views/OrdersView.vue'), meta: { title: '我的订单' } },
    { path: '/orders/:id', name: 'order', component: () => import('./views/OrderView.vue'), meta: { title: '订单详情', focusPage: true } },
    { path: '/me', alias: '/pages/index/index5', name: 'profile', component: () => import('./views/ProfileView.vue'), meta: { title: '我的' } },
    { path: '/activities', name: 'activities', component: () => import('./views/ShortcutView.vue'), meta: { title: '老板消费活动', focusPage: true } },
    { path: '/feedback', name: 'feedback', component: () => import('./views/ShortcutView.vue'), meta: { title: '反馈问题', focusPage: true } },
    { path: '/download', name: 'download', component: () => import('./views/ShortcutView.vue'), meta: { title: '下载怪兽 App', focusPage: true } },
    { path: '/content', name: 'editor', component: () => import('./views/ContentEditor.vue'), meta: { title: '店铺内容编辑', focusPage: true, beforeEntry: true } },
    { path: '/admin', name: 'admin', component: () => import('./views/AdminView.vue'), meta: { title: '店铺后台', focusPage: true, beforeEntry: true } },
    { path: '/:pathMatch(.*)*', name: 'missing', component: () => import('./views/MissingView.vue'), meta: { title: '页面不存在' } },
  ],
  scrollBehavior(to, from, saved) {
    if (saved) return saved;
    if (to.path !== from.path) return { top: 0 };
  },
});

router.beforeEach(async to => {
  if (to.name === 'editor' && backendEnabled) return { name: 'admin' };
  if (to.name === 'entry') return true;
  if (!to.meta.standalone && !to.meta.beforeEntry && !entryAccepted(content.value)) {
    return { name: 'entry', query: to.name === 'home' ? {} : { next: to.fullPath }, replace: true };
  }
  await ensurePublishedContent();
  return true;
});

async function start() {
  await loadProjectContent(preview => {
    const initial = router.resolve(window.location.hash.slice(1) || '/');
    return initial.name === 'entry' || (initial.name === 'home' && !entryAccepted(preview));
  });
  const app = createApp(App);
  app.use(router);
  await router.isReady();
  app.mount('#app');
  if (backendEnabled) app.onUnmount(watchPublishedContent());
  else loadRemoteContent();
  loadAccount().catch(() => {});
}

start().catch(error => {
  const panel = document.createElement('div');
  panel.className = 'storefront-startup-panel';
  const status = document.createElement('p');
  if (error.name === 'TimeoutError') status.textContent = '连接店铺超时，请重试。';
  else if (error.name === 'TypeError') status.textContent = '与店铺的连接中断，请检查网络后重试。';
  else status.textContent = error.message;
  status.setAttribute('role', 'alert');
  const retry = document.createElement('button');
  retry.type = 'button';
  retry.textContent = '重新加载';
  retry.addEventListener('click', () => window.location.reload());
  panel.append(status, retry);
  document.getElementById('app').replaceChildren(panel);
});
