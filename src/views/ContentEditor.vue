<script setup>
import { computed, onMounted, reactive, ref, watch } from 'vue';
import { ArrowDown, ArrowLeft, ArrowUp, ArrowUpRight, Download, Plus, RotateCcw, Save, Trash2, Upload } from '@lucide/vue';
import { clearPreview, content, copyContent, hasLocalPreview, hasRemoteContent, refreshPublishedContent, savePreview } from '../content/store.js';
import { api } from '../backend.js';
import { categoryIcons, defaultNavigation, navigationNames, sections, serviceTones, shortcutTargets, slideTargets, validateContent } from '../content/schema.js';
import EditorField from '../components/EditorField.vue';
import PriceField from '../components/PriceField.vue';
import MediaField from '../components/MediaField.vue';

const props = defineProps({ managed: { type: Boolean, default: false } });

const sectionLinks = {
  brand: '店铺与客服',
  entry: '进站确认',
  home: '首页板块',
  navigation: '导航入口',
  categories: '服务分类',
  services: '服务和价格',
  members: '队友',
  checkout: '下单表单',
  posts: '动态',
};

const draft = ref(copyContent());
const activeEntry = ref('');
const openServices = reactive(new Set());
const serviceFilter = ref('');
const serviceLimit = ref(20);
const fileInput = ref();
const feedback = ref('');
const failed = ref(false);
const working = ref(false);
const serverDraft = ref(null);
const savedDraft = ref('');
const dirty = computed(() => JSON.stringify(draft.value) !== (props.managed ? savedDraft.value : JSON.stringify(content.value)));
const filteredServices = computed(() => {
  const query = serviceFilter.value.trim().toLowerCase();
  return draft.value.services.map((service, index) => ({ service, index })).filter(({ service }) => !query || service.title.toLowerCase().includes(query));
});
const shownServices = computed(() => filteredServices.value.slice(0, serviceLimit.value));

watch(serviceFilter, () => { serviceLimit.value = 20; });

watch(content, (next, previous) => {
  if (props.managed) return;
  if (JSON.stringify(draft.value) === JSON.stringify(previous)) draft.value = copyContent(next);
});

onMounted(() => { if (props.managed) loadDraft(); });

function showFeedback(text, error = false) {
  failed.value = error;
  feedback.value = text;
}

function displayDraft(result) {
  draft.value = validateContent(result.draft);
  savedDraft.value = JSON.stringify(draft.value);
  serverDraft.value = { version: result.version, publishedRevision: result.publishedRevision, draftUnpublished: result.draftUnpublished };
}

async function loadDraft() {
  if (working.value || serverDraft.value && dirty.value && !window.confirm('要放弃表单里的改动，载入服务器草稿吗？')) return;
  working.value = true;
  try {
    displayDraft(await api('/admin/site'));
    showFeedback('');
  } catch (error) {
    showFeedback(error.message, true);
  } finally {
    working.value = false;
  }
}

async function save() {
  if (working.value) return;
  working.value = true;
  try {
    validateContent(draft.value);
    if (props.managed) {
      displayDraft(await api('/admin/site', { method: 'PUT', body: { draft: draft.value, version: serverDraft.value.version } }));
      showFeedback('草稿已保存到后台。');
    } else {
      savePreview(draft.value);
      showFeedback('已保存到当前浏览器，可以返回店铺查看。');
    }
  } catch (error) {
    showFeedback(error instanceof Error ? error.message : '配置保存失败。', true);
  } finally {
    working.value = false;
  }
}

async function publish() {
  if (working.value || dirty.value || !serverDraft.value?.draftUnpublished) return;
  working.value = true;
  try {
    displayDraft(await api('/admin/site/publish', { method: 'POST', body: { version: serverDraft.value.version } }));
    showFeedback(`已发布第 ${serverDraft.value.publishedRevision} 版，访客页面会自动更新。`);
    await refreshPublishedContent().catch(() => {});
  } catch (error) {
    showFeedback(error.message, true);
  } finally {
    working.value = false;
  }
}

function reset() {
  if (!window.confirm('要清除此浏览器的预览改动并恢复项目配置吗？')) return;
  try {
    clearPreview();
    draft.value = copyContent();
    showFeedback('已恢复当前项目配置。');
  } catch {
    showFeedback('未能恢复配置。请检查浏览器存储。', true);
  }
}

async function importConfig(event) {
  const input = event.target;
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;
  try {
    if (file.size > 3 * 1024 * 1024) throw new Error('请导入小于 3 MB 的 JSON 配置。');
    draft.value = validateContent(JSON.parse(await file.text()));
    activeEntry.value = '';
    openServices.clear();
    showFeedback(props.managed ? '已导入表单。保存草稿后可以发布。' : '已导入配置，保存后应用到店铺。');
  } catch (error) {
    showFeedback(error instanceof SyntaxError ? '文件内容不是有效的 JSON。' : error.message, true);
  }
}

function exportConfig() {
  try {
    validateContent(draft.value);
    const file = new Blob([`${JSON.stringify(draft.value, null, 2)}\n`], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(file);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'site.json';
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    showFeedback('配置已导出。可用它替换项目中的 src/content/site.json。');
  } catch (error) {
    showFeedback(error.message, true);
  }
}

function scrollToEditor(id) {
  document.getElementById(`editor-${id}`)?.scrollIntoView({ block: 'start', behavior: 'instant' });
}

function move(list, index, offset) {
  const next = index + offset;
  if (next < 0 || next >= list.length) return;
  [list[index], list[next]] = [list[next], list[index]];
}

const availableNav = computed(() => Object.keys(navigationNames).filter(id => !draft.value.navigation.some(item => item.id === id)));
const newNav = ref('');

function addNav() {
  if (!availableNav.value.includes(newNav.value)) return;
  draft.value.navigation.push({ id: newNav.value, label: navigationNames[newNav.value], visible: true });
  newNav.value = '';
}

function append(list, prefix, values, openEntry = true) {
  const id = `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
  list.push({ id, ...values });
  if (openEntry) activeEntry.value = id;
}

function addService() {
  const category = draft.value.categories[0];
  if (!category) {
    showFeedback('先添加一个服务分类。', true);
    scrollToEditor('categories');
    return;
  }
  const id = `service-${crypto.randomUUID().slice(0, 8)}`;
  draft.value.services.unshift({
    id, categoryId: category.id, subCategoryId: '', title: '', summary: '', description: '', tone: 'olive', image: '', featured: true, enabled: true,
    originPriceCents: 0, salesText: '', platforms: [],
    plans: [{ id: 'standard', name: '标准规格', duration: '', priceCents: 0, description: '' }],
    addons: [],
  });
  serviceFilter.value = '';
  activeEntry.value = id;
  openServices.add(id);
}

function trackService(event, id) {
  if (event.target.open) openServices.add(id);
  else openServices.delete(id);
}

function removeSubCategory(category, index) {
  const [child] = category.children.splice(index, 1);
  for (const service of draft.value.services) {
    if (service.categoryId === category.id && service.subCategoryId === child.id) service.subCategoryId = '';
  }
}

function removeCategory(index) {
  const category = draft.value.categories[index];
  if (draft.value.services.some(service => service.categoryId === category.id)) {
    showFeedback(`请先把「${category.title}」下的服务移到其他分类。`, true);
    return;
  }
  for (const member of draft.value.members) member.categoryIds = member.categoryIds.filter(id => id !== category.id);
  draft.value.categories.splice(index, 1);
}

function removePost(index) {
  const [post] = draft.value.posts.splice(index, 1);
  if (draft.value.club.announcement.postId === post.id) draft.value.club.announcement.postId = '';
}

function addPost() {
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  append(draft.value.posts, 'post', { title: '', summary: '', date: today, body: '', official: false });
}
</script>

<template>
  <div class="page-stack editor-page">
    <RouterLink v-if="!managed" :to="{ name: 'profile' }" class="back-link"><ArrowLeft :size="17" /> 我的</RouterLink>
    <header v-if="!managed" class="page-heading">
      <h1>店铺内容编辑</h1>
      <p>保存会更新当前浏览器的店铺。导出 JSON 可将配置带到其他设备或写回项目。</p>
    </header>

    <div class="editor-toolbar">
      <div class="editor-toolbar-status" aria-live="polite">
        <strong v-if="managed">{{ !serverDraft ? '正在读取服务器草稿' : dirty ? '有未保存的修改' : serverDraft.draftUnpublished ? '草稿待发布' : `已发布第 ${serverDraft.publishedRevision} 版` }}</strong>
        <strong v-else>{{ dirty ? '有未保存的修改' : hasLocalPreview ? '本地预览已保存' : hasRemoteContent ? '正在使用远程配置' : '正在使用项目配置' }}</strong>
        <RouterLink :to="{ name: 'home' }" class="section-link" target="_blank" rel="noopener">查看店铺 <ArrowUpRight :size="15" /></RouterLink>
      </div>
      <div class="editor-actions">
        <input ref="fileInput" type="file" accept=".json,application/json" hidden @change="importConfig" />
        <button v-if="managed" type="button" class="button button-quiet" :disabled="working" @click="loadDraft"><RotateCcw :size="16" /> 载入草稿</button>
        <button type="button" class="button button-quiet" :disabled="working || managed && !serverDraft" @click="fileInput.click()"><Upload :size="16" /> 导入</button>
        <button type="button" class="button button-quiet" :disabled="working || managed && !serverDraft" @click="exportConfig"><Download :size="16" /> 导出</button>
        <button type="button" class="button" :class="managed ? 'button-secondary' : 'button-primary'" :disabled="working || !dirty || managed && !serverDraft" @click="save"><Save :size="16" /> {{ managed ? '保存草稿' : '保存预览' }}</button>
        <button v-if="managed" type="button" class="button button-primary" :disabled="working || dirty || !serverDraft?.draftUnpublished" @click="publish">发布到店铺</button>
      </div>
      <p v-if="feedback" class="feedback editor-feedback" :class="{ error: failed }" :role="failed ? 'alert' : 'status'">{{ feedback }}</p>
    </div>

    <fieldset v-if="!managed || serverDraft" class="editor-grid" :disabled="working">
      <nav class="editor-nav" aria-label="编辑板块">
        <button v-for="(label, key) in sectionLinks" :key="key" type="button" class="button button-quiet" @click="scrollToEditor(key)">{{ label }}</button>
      </nav>

      <div class="editor-sections">
        <section id="editor-brand" class="editor-section">
          <h2>店铺与客服</h2>
          <div class="editor-fields">
            <EditorField v-model="draft.club.name" label="店铺名称" />
            <EditorField v-model="draft.club.tagline" label="店铺简介" />
            <EditorField v-model="draft.club.versionText" label="个人页版本文字" />
            <MediaField v-model="draft.club.logo" label="标志图片地址" :upload="managed" />
            <label class="field"><span>主题强调色</span><input v-model="draft.theme.accent" type="color" /></label>
            <label class="field"><span>店铺版式</span><select v-model="draft.theme.style"><option value="reference">怪兽俱乐部 H5</option><option value="classic">原型店铺</option></select></label>
            <EditorField v-model="draft.club.support.title" label="客服弹窗标题" />
            <EditorField v-model="draft.club.support.contact" label="客服账号" />
            <EditorField v-model="draft.club.support.hours" label="客服时间" />
            <EditorField v-model="draft.club.support.url" label="客服链接" type="url" placeholder="https://" />
            <EditorField v-model="draft.club.recruitment.label" label="招募入口文字" />
            <EditorField v-model="draft.club.recruitment.url" label="招募链接" type="url" placeholder="https://" />
            <EditorField v-model="draft.club.support.description" label="客服说明" type="textarea" class="full-field" />
          </div>
        </section>

        <section id="editor-entry" class="editor-section">
          <h2>进站确认</h2>
          <label class="check-field"><input v-model="draft.entry.enabled" type="checkbox" /> 显示进站确认页</label>
          <div class="editor-fields">
            <EditorField v-model="draft.entry.navTitle" label="进站页标题" />
            <EditorField v-model="draft.entry.title" label="提示卡标题" />
            <EditorField v-model="draft.entry.message" label="提示正文" />
            <EditorField v-model="draft.entry.footer" label="底部提示" />
            <EditorField v-model="draft.entry.consentLabel" label="勾选提示" />
            <EditorField v-model="draft.entry.buttonLabel" label="确认按钮文字" />
            <EditorField v-model="draft.entry.agreement.title" label="用户协议链接文字" />
            <EditorField v-model="draft.entry.privacy.title" label="隐私政策链接文字" />
            <EditorField v-model="draft.entry.policyTitle" label="协议页标题" />
            <EditorField v-model="draft.entry.revision" label="确认版本" />
            <EditorField v-model="draft.entry.agreement.body" label="用户协议正文" type="textarea" class="full-field" :rows="5" />
            <EditorField v-model="draft.entry.privacy.body" label="隐私政策正文" type="textarea" class="full-field" :rows="5" />
          </div>
        </section>

        <section id="editor-home" class="editor-section">
          <h2>首页板块</h2>
          <div class="editor-block-list">
            <div v-for="(block, index) in draft.home.sections" :key="block.id" class="editor-block">
              <label class="check-field"><input v-model="block.visible" type="checkbox" /> 显示{{ sections[block.id] }}</label>
              <div class="move-buttons">
                <button type="button" class="icon-button" :aria-label="`上移${sections[block.id]}`" :disabled="index === 0" @click="move(draft.home.sections, index, -1)"><ArrowUp :size="16" /></button>
                <button type="button" class="icon-button" :aria-label="`下移${sections[block.id]}`" :disabled="index === draft.home.sections.length - 1" @click="move(draft.home.sections, index, 1)"><ArrowDown :size="16" /></button>
              </div>
            </div>
          </div>
          <div class="editor-fields">
            <label class="field"><span>轮播高度</span><input v-model.number="draft.home.bannerHeight" type="number" min="80" max="380" /></label>
            <label class="field"><span>每行商品数量</span><select v-model="draft.home.goodsColumns"><option v-for="count in [1, 2, 3, 4]" :key="count" :value="count">{{ count }} 列</option></select></label>
            <MediaField v-model="draft.home.bannerImage" label="通栏图片地址" :upload="managed" />
            <label class="field"><span>每行快捷入口数量</span><select v-model="draft.home.shortcutColumns"><option v-for="count in [2, 3, 4, 5]" :key="count" :value="count">{{ count }} 列</option></select></label>
          </div>
          <div class="editor-subsection">
            <div class="editor-section-heading"><h3>轮播图</h3><button type="button" class="button button-secondary small-button" @click="append(draft.home.slides, 'slide', { title: '', description: '', buttonText: '查看服务', buttonTarget: '/services', image: '', showOn: ['h5', 'wechat'] })"><Plus :size="16" /> 添加</button></div>
            <details v-for="(slide, index) in draft.home.slides" :key="slide.id" class="editor-item" :open="index === 0 || slide.id === activeEntry">
              <summary>{{ slide.title.replace(/\n/g, ' ') || '新轮播图' }}</summary>
              <div class="editor-item-body">
                <div class="editor-fields">
                  <EditorField v-model="slide.title" label="轮播标题" type="textarea" :rows="2" />
                  <EditorField v-model="slide.description" label="轮播说明" type="textarea" :rows="2" />
                  <MediaField v-model="slide.image" label="轮播图片地址" class="full-field" :upload="managed" />
                  <EditorField v-model="slide.buttonText" label="轮播按钮文字" />
                  <label class="field"><span>轮播按钮跳转</span><select v-model="slide.buttonTarget"><option v-for="(label, key) in slideTargets" :key="key" :value="key">{{ label }}</option></select></label>
                  <fieldset class="full-field editor-check-list"><legend>显示平台</legend><label class="check-field"><input v-model="slide.showOn" type="checkbox" value="h5" /> 普通浏览器</label><label class="check-field"><input v-model="slide.showOn" type="checkbox" value="wechat" /> 微信内</label></fieldset>
                </div>
                <div class="editor-item-actions">
                  <button type="button" class="button button-quiet small-button" :disabled="index === 0" @click="move(draft.home.slides, index, -1)"><ArrowUp :size="15" /> 上移轮播图</button>
                  <button type="button" class="button button-quiet small-button" :disabled="index === draft.home.slides.length - 1" @click="move(draft.home.slides, index, 1)"><ArrowDown :size="15" /> 下移轮播图</button>
                  <button type="button" class="button button-quiet small-button delete-button" @click="draft.home.slides.splice(index, 1)"><Trash2 :size="15" /> 移除</button>
                </div>
              </div>
            </details>
          </div>
          <div class="editor-subsection">
            <div class="editor-section-heading"><h3>快捷入口</h3><button type="button" class="button button-secondary small-button" @click="append(draft.home.shortcuts, 'shortcut', { title: '', target: 'services', href: '', image: '', color: '#5a4330', showOn: ['h5', 'wechat'] })"><Plus :size="16" /> 添加入口</button></div>
            <details v-for="(shortcut, index) in draft.home.shortcuts" :key="shortcut.id" class="editor-item" :open="shortcut.id === activeEntry">
              <summary>{{ shortcut.title || '新快捷入口' }}</summary>
              <div class="editor-item-body">
                <div class="editor-fields">
                  <EditorField v-model="shortcut.title" label="入口文字" />
                  <MediaField v-model="shortcut.image" label="入口图片地址" :upload="managed" />
                  <label class="field"><span>入口跳转</span><select v-model="shortcut.target"><option v-for="(label, key) in shortcutTargets" :key="key" :value="key">{{ label }}</option></select></label>
                  <EditorField v-model="shortcut.href" label="外部链接" placeholder="可选 HTTPS 地址" />
                  <label class="field"><span>入口文字颜色</span><input v-model="shortcut.color" type="color" /></label>
                  <fieldset class="full-field editor-check-list"><legend>显示平台</legend><label class="check-field"><input v-model="shortcut.showOn" type="checkbox" value="h5" /> 普通浏览器</label><label class="check-field"><input v-model="shortcut.showOn" type="checkbox" value="wechat" /> 微信内</label></fieldset>
                </div>
                <div class="editor-item-actions">
                  <button type="button" class="button button-quiet small-button" :disabled="index === 0" @click="move(draft.home.shortcuts, index, -1)"><ArrowUp :size="15" /> 上移</button>
                  <button type="button" class="button button-quiet small-button" :disabled="index === draft.home.shortcuts.length - 1" @click="move(draft.home.shortcuts, index, 1)"><ArrowDown :size="15" /> 下移</button>
                  <button type="button" class="button button-quiet small-button delete-button" @click="draft.home.shortcuts.splice(index, 1)"><Trash2 :size="15" /> 移除</button>
                </div>
              </div>
            </details>
          </div>
          <div class="editor-subsection">
            <h3>公告与标题</h3>
            <div class="editor-fields">
              <EditorField v-model="draft.club.announcement.label" label="公告标签" />
              <label class="field"><span>公告跳转文章</span><select v-model="draft.club.announcement.postId"><option value="">只显示公告</option><option v-for="post in draft.posts" :key="post.id" :value="post.id">{{ post.title || '未命名动态' }}</option></select></label>
              <EditorField v-model="draft.club.announcement.text" label="公告正文" class="full-field" />
              <EditorField v-model="draft.home.noticeDetail" label="公告弹窗内容" type="textarea" class="full-field" />
              <label class="check-field full-field"><input v-model="draft.home.noticeAuto" type="checkbox" /> 进首页自动弹出公告</label>
              <EditorField v-model="draft.home.headings.categories" label="分类板块标题" />
              <EditorField v-model="draft.home.headings.featured" label="热门服务板块标题" />
              <EditorField v-model="draft.home.headings.updates" label="动态板块标题" />
            </div>
          </div>
        </section>

        <section id="editor-navigation" class="editor-section">
          <div class="editor-section-heading"><h2>导航入口</h2><button type="button" class="button button-quiet small-button" @click="draft.navigation = defaultNavigation(draft.theme.style)">恢复版式默认导航</button></div>
          <div v-for="(item, index) in draft.navigation" :key="item.id" class="editor-block editor-navigation-block">
            <EditorField v-model="item.label" :label="`${navigationNames[item.id]}入口文字`" />
            <label class="check-field"><input v-model="item.visible" type="checkbox" /> 显示</label>
            <div class="move-buttons">
              <button type="button" class="icon-button" :disabled="index === 0" :aria-label="`上移${item.label}`" @click="move(draft.navigation, index, -1)"><ArrowUp :size="16" /></button>
              <button type="button" class="icon-button" :disabled="index === draft.navigation.length - 1" :aria-label="`下移${item.label}`" @click="move(draft.navigation, index, 1)"><ArrowDown :size="16" /></button>
              <button type="button" class="icon-button delete-button" :aria-label="`移除${item.label}`" @click="draft.navigation.splice(index, 1)"><Trash2 :size="16" /></button>
            </div>
            <div class="editor-fields full-field">
              <MediaField v-model="item.image" :label="`${navigationNames[item.id]}图标`" :upload="managed" />
              <MediaField v-model="item.activeImage" :label="`${navigationNames[item.id]}选中图标`" :upload="managed" />
            </div>
          </div>
          <div v-if="availableNav.length" class="editor-section-heading">
            <label class="field"><span>选一个入口</span><select v-model="newNav"><option value="">请选择</option><option v-for="id in availableNav" :key="id" :value="id">{{ navigationNames[id] }}</option></select></label>
            <button class="button button-secondary small-button" type="button" :disabled="!newNav" @click="addNav"><Plus :size="16" /> 添加入口</button>
          </div>
        </section>

        <section id="editor-categories" class="editor-section">
          <div class="editor-section-heading"><h2>服务分类</h2><button type="button" class="button button-secondary small-button" @click="append(draft.categories, 'category', { title: '', description: '', icon: 'team', image: '', children: [] })"><Plus :size="16" /> 添加分类</button></div>
          <details v-for="(category, index) in draft.categories" :key="category.id" class="editor-item" :open="category.id === activeEntry">
            <summary>{{ category.title || '新分类' }}</summary>
            <div class="editor-item-body">
              <div class="editor-fields">
                <EditorField v-model="category.title" label="分类名称" />
                <label class="field"><span>分类图标</span><select v-model="category.icon"><option v-for="(label, key) in categoryIcons" :key="key" :value="key">{{ label }}</option></select></label>
                <EditorField v-model="category.description" label="分类简介" class="full-field" />
                <MediaField v-model="category.image" label="分类图片地址" class="full-field" :upload="managed" />
              </div>
              <div class="editor-subsection">
                <div class="editor-section-heading"><h3>子分类</h3><button type="button" class="button button-quiet small-button" @click="append(category.children, 'subcategory', { title: '', image: '' }, false)"><Plus :size="15" /> 添加子分类</button></div>
                <div v-for="(child, childIndex) in category.children" :key="child.id" class="nested-editor">
                  <div class="editor-fields"><EditorField v-model="child.title" label="子分类名称" /><MediaField v-model="child.image" label="子分类图片地址" :upload="managed" /></div>
                  <button type="button" class="button button-quiet small-button delete-button" @click="removeSubCategory(category, childIndex)"><Trash2 :size="15" /> 移除子分类</button>
                </div>
              </div>
              <div class="editor-item-actions">
                <button type="button" class="button button-quiet small-button" :disabled="index === 0" @click="move(draft.categories, index, -1)"><ArrowUp :size="15" /> 上移</button>
                <button type="button" class="button button-quiet small-button" :disabled="index === draft.categories.length - 1" @click="move(draft.categories, index, 1)"><ArrowDown :size="15" /> 下移</button>
                <button type="button" class="button button-quiet small-button delete-button" @click="removeCategory(index)"><Trash2 :size="15" /> 移除</button>
              </div>
            </div>
          </details>
        </section>

        <section id="editor-services" class="editor-section">
          <div class="editor-section-heading"><h2>服务和价格</h2><button type="button" class="button button-secondary small-button" @click="addService"><Plus :size="16" /> 添加服务</button></div>
          <EditorField v-model="serviceFilter" label="查找要编辑的商品" type="search" />
          <details v-for="{ service, index } in shownServices" :key="service.id" class="editor-item" :open="service.id === activeEntry" @toggle="trackService($event, service.id)">
            <summary>{{ service.title || '新服务' }}</summary>
            <div v-if="openServices.has(service.id)" class="editor-item-body">
              <div class="editor-fields">
                <EditorField v-model="service.title" label="服务名称" />
                <label class="field"><span>所属分类</span><select v-model="service.categoryId" @change="service.subCategoryId = ''"><option v-for="category in draft.categories" :key="category.id" :value="category.id">{{ category.title }}</option></select></label>
                <label class="field"><span>子分类</span><select v-model="service.subCategoryId"><option value="">无子分类</option><option v-for="child in draft.categories.find(category => category.id === service.categoryId)?.children" :key="child.id" :value="child.id">{{ child.title }}</option></select></label>
                <PriceField v-model="service.originPriceCents" label="划线价格（元）" />
                <EditorField v-model="service.salesText" label="销量显示文字" />
                <label class="field"><span>游戏区服（顿号分隔）</span><input :value="service.platforms.join('、')" @change="service.platforms = $event.target.value.split(/[、，,]/).map(item => item.trim()).filter(Boolean)" /></label>
                <EditorField v-model="service.summary" label="服务简介" class="full-field" />
                <EditorField v-model="service.description" label="服务详情" class="full-field" type="textarea" />
                <MediaField v-model="service.image" label="服务图片地址" :upload="managed" />
                <label class="check-field"><input v-model="service.enabled" type="checkbox" /> 商品上架</label>
                <label class="field"><span>服务卡片配色</span><select v-model="service.tone"><option v-for="(label, key) in serviceTones" :key="key" :value="key">{{ label }}</option></select></label>
                <label v-if="draft.theme.style === 'classic'" class="check-field full-field"><input v-model="service.featured" type="checkbox" /> 在首页热门服务显示</label>
              </div>
              <div class="editor-subsection">
                <div class="editor-section-heading"><h3>方案</h3><button type="button" class="button button-quiet small-button" @click="append(service.plans, 'plan', { name: '', duration: '', description: '', priceCents: 0 }, false)"><Plus :size="15" /> 添加方案</button></div>
                <div v-for="(plan, planIndex) in service.plans" :key="plan.id" class="nested-editor">
                  <div class="editor-fields">
                    <EditorField v-model="plan.name" label="方案名称" />
                    <EditorField v-model="plan.duration" label="方案时长" />
                    <PriceField v-model="plan.priceCents" />
                    <EditorField v-model="plan.description" label="方案说明" />
                  </div>
                  <button v-if="service.plans.length > 1" type="button" class="button button-quiet small-button delete-button" @click="service.plans.splice(planIndex, 1)"><Trash2 :size="15" /> 移除方案</button>
                </div>
              </div>
              <div class="editor-subsection">
                <div class="editor-section-heading"><h3>附加服务</h3><button type="button" class="button button-quiet small-button" @click="append(service.addons, 'addon', { name: '', priceCents: 0 }, false)"><Plus :size="15" /> 添加附加服务</button></div>
                <div v-for="(addon, addonIndex) in service.addons" :key="addon.id" class="nested-editor">
                  <div class="editor-fields"><EditorField v-model="addon.name" label="附加服务名称" /><PriceField v-model="addon.priceCents" /></div>
                  <button type="button" class="button button-quiet small-button delete-button" @click="service.addons.splice(addonIndex, 1)"><Trash2 :size="15" /> 移除附加服务</button>
                </div>
              </div>
              <div class="editor-item-actions">
                <button type="button" class="button button-quiet small-button" :disabled="index === 0" @click="move(draft.services, index, -1)"><ArrowUp :size="15" /> 上移服务</button>
                <button type="button" class="button button-quiet small-button" :disabled="index === draft.services.length - 1" @click="move(draft.services, index, 1)"><ArrowDown :size="15" /> 下移服务</button>
                <button type="button" class="button button-quiet small-button delete-button" @click="draft.services.splice(index, 1)"><Trash2 :size="15" /> 移除服务</button>
              </div>
            </div>
          </details>
          <button v-if="shownServices.length < filteredServices.length" type="button" class="button button-secondary" @click="serviceLimit += 20">显示更多商品（{{ shownServices.length }}/{{ filteredServices.length }}）</button>
        </section>

        <section id="editor-members" class="editor-section">
          <div class="editor-section-heading"><h2>队友</h2><button type="button" class="button button-secondary small-button" @click="append(draft.members, 'member', { name: '', role: '', group: '', bio: '', categoryIds: [], available: true, image: '' })"><Plus :size="16" /> 添加队友</button></div>
          <details v-for="(member, index) in draft.members" :key="member.id" class="editor-item" :open="member.id === activeEntry">
            <summary>{{ member.name || '新队友' }}</summary>
            <div class="editor-item-body">
              <div class="editor-fields">
                <EditorField v-model="member.name" label="队友昵称" />
                <EditorField v-model="member.role" label="队友身份" />
                <EditorField v-model="member.group" label="打手分组" />
                <MediaField v-model="member.image" label="头像地址" :upload="managed" />
                <label class="check-field"><input v-model="member.available" type="checkbox" /> 目前可预约</label>
                <EditorField v-model="member.bio" label="队友介绍" type="textarea" class="full-field" />
                <fieldset class="full-field editor-check-list"><legend>擅长方向</legend><label v-for="category in draft.categories" :key="category.id" class="check-field"><input v-model="member.categoryIds" type="checkbox" :value="category.id" /> {{ category.title }}</label></fieldset>
              </div>
              <button type="button" class="button button-quiet small-button delete-button" @click="draft.members.splice(index, 1)"><Trash2 :size="15" /> 移除队友</button>
            </div>
          </details>
        </section>

        <section id="editor-checkout" class="editor-section">
          <h2>下单表单</h2>
          <div class="editor-fields">
            <label class="check-field"><input v-model="draft.checkout.enabled" type="checkbox" /> 接受新订单</label>
            <label v-if="managed" class="check-field"><input v-model="draft.checkout.requireLogin" type="checkbox" /> 下单前必须登录</label>
            <EditorField v-model="draft.checkout.gameIdLabel" label="游戏编号字段" />
            <EditorField v-model="draft.checkout.gameIdPlaceholder" label="游戏编号输入提示" />
            <EditorField v-model="draft.checkout.platformLabel" label="区服字段" />
            <EditorField v-model="draft.checkout.noteLabel" label="备注字段" />
            <EditorField v-model="draft.checkout.notePlaceholder" label="备注输入提示" />
            <EditorField v-model="draft.checkout.notice" label="下单须知" type="textarea" class="full-field" :rows="5" />
            <EditorField v-if="managed" v-model="draft.checkout.paymentInstructions" label="收款说明" type="textarea" class="full-field" :rows="4" placeholder="填写收款方式、收款人和付款备注要求。发布后买家可在订单详情查看。" />
            <MediaField v-if="managed" v-model="draft.checkout.paymentQr" label="收款二维码" class="full-field" upload />
          </div>
        </section>

        <section id="editor-posts" class="editor-section">
          <div class="editor-section-heading"><h2>动态</h2><button type="button" class="button button-secondary small-button" @click="addPost"><Plus :size="16" /> 添加动态</button></div>
          <details v-for="(post, index) in draft.posts" :key="post.id" class="editor-item" :open="post.id === activeEntry">
            <summary>{{ post.title || '新动态' }}</summary>
            <div class="editor-item-body">
              <div class="editor-fields">
                <EditorField v-model="post.title" label="动态标题" />
                <EditorField v-model="post.date" label="发布日期" type="date" />
                <label class="check-field"><input v-model="post.official" type="checkbox" /> 在官方消息中显示</label>
                <EditorField v-model="post.summary" label="动态摘要" class="full-field" />
                <EditorField v-model="post.body" label="动态正文" type="textarea" :rows="5" class="full-field" />
              </div>
              <button type="button" class="button button-quiet small-button delete-button" @click="removePost(index)"><Trash2 :size="15" /> 移除动态</button>
            </div>
          </details>
        </section>

        <button v-if="!managed" type="button" class="button button-quiet restore-button" :disabled="!hasLocalPreview && !dirty" @click="reset"><RotateCcw :size="16" /> 恢复项目配置</button>
      </div>
    </fieldset>
  </div>
</template>
