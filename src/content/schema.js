export const sections = {
  hero: '首屏轮播',
  announcement: '公告栏',
  shortcuts: '快捷入口',
  banner: '通栏图片',
  categories: '服务分类',
  featured: '热门服务',
  updates: '俱乐部动态',
};

export const categoryIcons = {
  team: '组队',
  target: '技巧',
  compass: '探索',
  review: '复盘',
};

export const serviceTones = {
  olive: '苔绿',
  sand: '沙金',
  slate: '雾蓝',
  plum: '灰紫',
};

export const slideTargets = {
  '/services': '服务目录',
  '/members': '队友',
  '/updates': '俱乐部动态',
};

export const shortcutTargets = {
  activities: '活动入口',
  feedback: '反馈入口',
  download: '下载入口',
  services: '商品分类',
  orders: '我的订单',
};

export const navigationNames = { home: '首页', services: '分类', members: '打手', messages: '消息', orders: '订单', profile: '我的' };

export function defaultNavigation(style) {
  const names = style === 'reference' ? ['home', 'services', 'members', 'messages', 'profile'] : ['home', 'services', 'members', 'orders', 'profile'];
  return names.map(id => ({ id, label: style !== 'reference' && id === 'services' ? '服务' : style !== 'reference' && id === 'members' ? '队友' : navigationNames[id], visible: true, image: '', activeImage: '' }));
}

const entryDefaults = {
  enabled: false,
  revision: '1',
  navTitle: '年龄提示',
  title: '未满18岁禁止下单',
  message: '未满18岁禁止下单',
  footer: '未满18岁禁止下单',
  consentLabel: '我已阅读并同意',
  buttonLabel: '确认进入',
  policyTitle: '用户协议和隐私政策',
  checks: [],
  agreement: { title: '用户协议', body: '' },
  privacy: { title: '隐私保护政策', body: '' },
};

const idPattern = /^[a-z0-9][a-z0-9-]{0,63}$/;

function requireValue(condition, message) {
  if (!condition) throw new Error(message);
}

function object(value, label) {
  requireValue(value && typeof value === 'object' && !Array.isArray(value), `${label}的格式不正确。`);
}

function fields(value, labels, optional = []) {
  for (const [key, label] of Object.entries(labels)) {
    const input = value[key];
    requireValue(typeof input === 'string' && (optional.includes(key) || input.trim()), `请填写${label}。`);
  }
}

function collection(items, label) {
  requireValue(Array.isArray(items), `${label}应为列表。`);
  const ids = new Set();
  for (const item of items) {
    object(item, label);
    requireValue(typeof item.id === 'string' && idPattern.test(item.id) && !ids.has(item.id), `${label}有重复或无效的编号。`);
    ids.add(item.id);
  }
  return ids;
}

function isHttps(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password;
  } catch {
    return false;
  }
}

function media(value, label) {
  const localFile = typeof value === 'string' && /^\/media\/[\p{L}\p{N}_./ -]+$/u.test(value) && !value.includes('..');
  requireValue(typeof value === 'string' && (!value || localFile || isHttps(value)), `${label}请使用 /media/ 目录下的文件或 HTTPS 图片地址。`);
}

function price(value, label) {
  requireValue(Number.isSafeInteger(value) && value >= 0 && value <= 100000000, `「${label}」的价格无效。`);
}

function displayChannels(item) {
  item.showOn ??= ['h5', 'wechat'];
  requireValue(Array.isArray(item.showOn) && item.showOn.every(channel => channel === 'h5' || channel === 'wechat'), '首页显示平台格式不正确。');
}

export function validateContent(config) {
  object(config, '店铺配置');
  requireValue(config.version === 1, '请导入第 1 版店铺配置。');
  const { club, theme, home, categories, services, members, posts } = config;
  config.entry ??= JSON.parse(JSON.stringify(entryDefaults));
  const { entry } = config;
  object(entry, '进站确认页');
  entry.policyTitle ??= entryDefaults.policyTitle;
  entry.checks ??= [];
  requireValue(Array.isArray(entry.checks) && entry.checks.length <= 8, '进站确认项最多支持 8 条。');
  for (const check of entry.checks) {
    object(check, '进站确认项');
    fields(check, { title: '确认项标题', desc: '确认项说明' }, ['desc']);
    requireValue(check.title.length <= 100 && check.desc.length <= 300, '确认项标题最多 100 字，说明最多 300 字。');
  }
  fields(entry, { revision: '进站确认版本', navTitle: '进站页标题', title: '提示标题', message: '提示正文', footer: '底部提示', consentLabel: '同意文字', buttonLabel: '进入按钮文字', policyTitle: '协议页标题' }, ['footer']);
  requireValue(typeof entry.enabled === 'boolean', '进站页的开关格式不正确。');
  for (const policy of [entry.agreement, entry.privacy]) {
    object(policy, '协议页面');
    fields(policy, { title: '协议标题', body: '协议正文' }, ['body']);
  }
  object(club, '店铺信息');
  fields(club, { name: '店铺名称', tagline: '店铺简介' });
  club.versionText ??= '';
  fields(club, { versionText: '版本显示文字' }, ['versionText']);
  media(club.logo, '店铺标志图片');
  object(club.support, '客服');
  fields(club.support, { title: '客服标题', description: '客服说明', hours: '客服时间', contact: '客服账号', url: '客服链接' }, ['description', 'hours', 'contact', 'url']);
  requireValue(!club.support.url || isHttps(club.support.url), '客服链接请使用 HTTPS 地址。');
  club.recruitment ??= { label: '打手招募', url: '' };
  object(club.recruitment, '打手招募');
  fields(club.recruitment, { label: '招募入口文字', url: '招募链接' }, ['url']);
  requireValue(!club.recruitment.url || isHttps(club.recruitment.url), '招募链接请使用 HTTPS 地址。');
  object(club.announcement, '公告');
  fields(club.announcement, { label: '公告标签', text: '公告正文', postId: '公告关联文章' }, ['postId']);
  object(theme, '主题');
  theme.style ??= 'classic';
  requireValue(['classic', 'reference'].includes(theme.style), '店铺样式无法识别。');
  requireValue(typeof theme.accent === 'string' && /^#[a-f0-9]{6}$/i.test(theme.accent), '主题色请使用 6 位十六进制颜色。');
  config.navigation ??= defaultNavigation(theme.style);
  collection(config.navigation, '底部导航');
  requireValue(config.navigation.some(item => item.visible === true), '底部导航请保留至少一个入口。');
  for (const item of config.navigation) {
    fields(item, { label: '导航文字' });
    requireValue(Object.hasOwn(navigationNames, item.id) && typeof item.visible === 'boolean' && item.label.length <= 12, '导航入口或文字无效。');
    item.image ??= '';
    item.activeImage ??= '';
    media(item.image, `「${item.label}」的导航图标`);
    media(item.activeImage, `「${item.label}」选中时的图标`);
  }

  object(home, '首页');
  const blockIds = collection(home.sections, '首页板块');
  for (const id of ['shortcuts', 'banner']) {
    if (blockIds.has(id)) continue;
    home.sections.push({ id, visible: false });
    blockIds.add(id);
  }
  requireValue(Object.keys(sections).every(id => blockIds.has(id)) && blockIds.size === Object.keys(sections).length, '首页板块有缺失或无法识别的项目。');
  requireValue(home.sections.every(block => typeof block.visible === 'boolean'), '首页板块的显示设置格式不正确。');
  object(home.headings, '首页板块标题');
  fields(home.headings, { categories: '分类标题', featured: '热门服务标题', updates: '动态标题' });
  collection(home.slides, '轮播图');
  requireValue(home.slides.length || !home.sections.find(block => block.id === 'hero').visible, '请保留至少一张轮播图，或关闭首屏轮播。');
  for (const slide of home.slides) {
    fields(slide, { title: '轮播标题', description: '轮播说明', buttonText: '按钮文字', buttonTarget: '按钮目标' }, ['description', 'buttonText']);
    requireValue(Object.hasOwn(slideTargets, slide.buttonTarget), '轮播按钮跳转地址无效。');
    media(slide.image, '轮播图片');
    displayChannels(slide);
  }
  home.bannerImage ??= '';
  home.noticeDetail ??= '';
  home.noticeAuto ??= false;
  home.bannerHeight ??= 150;
  home.goodsColumns ??= 2;
  home.shortcutColumns ??= 3;
  home.shortcuts ??= [];
  media(home.bannerImage, '通栏图片');
  fields(home, { noticeDetail: '公告详情' }, ['noticeDetail']);
  requireValue(typeof home.noticeAuto === 'boolean', '公告自动显示设置无效。');
  requireValue(Number.isSafeInteger(home.bannerHeight) && home.bannerHeight >= 80 && home.bannerHeight <= 380, '轮播高度应在 80 到 380 之间。');
  requireValue([1, 2, 3, 4].includes(home.goodsColumns) && [2, 3, 4, 5].includes(home.shortcutColumns), '首页列数设置无效。');
  collection(home.shortcuts, '快捷入口');
  for (const shortcut of home.shortcuts) {
    fields(shortcut, { title: '快捷入口标题', target: '快捷入口跳转', href: '快捷入口链接' }, ['href']);
    requireValue(Object.hasOwn(shortcutTargets, shortcut.target), '快捷入口跳转无效。');
    requireValue(!shortcut.href || isHttps(shortcut.href), '快捷入口链接请使用 HTTPS 地址。');
    requireValue(typeof shortcut.color === 'string' && /^#[a-f0-9]{6}$/i.test(shortcut.color), '快捷入口文字颜色无效。');
    media(shortcut.image, '快捷入口图片');
    displayChannels(shortcut);
  }

  const categoryIds = collection(categories, '服务分类');
  for (const category of categories) {
    fields(category, { title: '分类名称', description: '分类简介', icon: '分类图标' }, ['description']);
    requireValue(Object.hasOwn(categoryIcons, category.icon), '服务分类图标无效。');
    category.image ??= '';
    category.children ??= [];
    media(category.image, '分类图片');
    collection(category.children, '子分类');
    for (const child of category.children) {
      fields(child, { title: '子分类名称' });
      media(child.image, '子分类图片');
    }
  }
  collection(services, '服务');
  for (const service of services) {
    fields(service, { title: '服务名称', categoryId: '服务所属分类', summary: '服务简介', description: '服务详情', tone: '服务配色' }, ['summary', 'description']);
    requireValue(categoryIds.has(service.categoryId), `请为「${service.title}」选择一个现有分类。`);
    requireValue(typeof service.featured === 'boolean' && Object.hasOwn(serviceTones, service.tone), `「${service.title}」的首页推荐或配色设置无效。`);
    service.enabled ??= true;
    requireValue(typeof service.enabled === 'boolean', `「${service.title}」的上架设置无效。`);
    media(service.image, `「${service.title}」的图片`);
    service.gallery ??= [];
    requireValue(Array.isArray(service.gallery) && service.gallery.length <= 8, `「${service.title}」最多可以添加 8 张详情图。`);
    for (const image of service.gallery) media(image, `「${service.title}」的详情图`);
    service.gallery = service.gallery.filter(image => image !== '');
    service.subCategoryId ??= '';
    service.salesText ??= '';
    service.platforms ??= [];
    service.originPriceCents ??= 0;
    fields(service, { subCategoryId: '所属子分类', salesText: '销量文字' }, ['subCategoryId', 'salesText']);
    const category = categories.find(item => item.id === service.categoryId);
    requireValue(!service.subCategoryId || category.children.some(child => child.id === service.subCategoryId), `「${service.title}」所属子分类无效。`);
    requireValue(Array.isArray(service.platforms) && service.platforms.every(platform => typeof platform === 'string' && platform.trim()), '游戏区服格式无效。');
    price(service.originPriceCents, '划线价格');
    collection(service.plans, '服务方案');
    requireValue(service.plans.length > 0, `请为「${service.title}」保留至少一个方案。`);
    for (const plan of service.plans) {
      fields(plan, { name: '方案名称', duration: '方案时长', description: '方案说明' }, ['duration', 'description']);
      price(plan.priceCents, plan.name);
    }
    collection(service.addons, '附加服务');
    for (const addon of service.addons) {
      fields(addon, { name: '附加服务名称' });
      price(addon.priceCents, addon.name);
    }
  }

  collection(members, '队友');
  for (const member of members) {
    member.group ??= '';
    fields(member, { name: '队友昵称', role: '队友身份', bio: '队友介绍', group: '打手分组' }, ['bio', 'group']);
    requireValue(Array.isArray(member.categoryIds) && member.categoryIds.every(id => categoryIds.has(id)), `「${member.name}」的擅长方向无效。`);
    requireValue(typeof member.available === 'boolean', `「${member.name}」的可约状态无效。`);
    media(member.image, `「${member.name}」的头像`);
  }

  const postIds = collection(posts, '动态');
  for (const post of posts) {
    fields(post, { title: '动态标题', summary: '动态摘要', body: '动态正文', date: '发布日期' }, ['summary']);
    post.official ??= false;
    requireValue(typeof post.official === 'boolean', '官方消息开关格式不正确。');
    const date = new Date(`${post.date}T00:00:00Z`);
    requireValue(Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === post.date, '请填写有效的动态发布日期。');
  }
  requireValue(!club.announcement.postId || postIds.has(club.announcement.postId), '公告关联的动态已不存在。');
  config.checkout ??= { notice: '', gameIdLabel: '数字编码ID', gameIdPlaceholder: '请输入数字编码ID', platformLabel: '游戏区服', noteLabel: '下单备注', notePlaceholder: '选填' };
  object(config.checkout, '下单表单');
  fields(config.checkout, { notice: '下单须知', gameIdLabel: '游戏编号字段', gameIdPlaceholder: '游戏编号提示', platformLabel: '区服字段', noteLabel: '备注字段', notePlaceholder: '备注提示' }, ['notice', 'gameIdPlaceholder', 'notePlaceholder']);
  config.checkout.paymentInstructions ??= '';
  config.checkout.paymentQr ??= '';
  requireValue(typeof config.checkout.paymentInstructions === 'string' && config.checkout.paymentInstructions.length <= 2000, '付款说明最多 2000 个字符。');
  media(config.checkout.paymentQr, '收款码');
  config.checkout.enabled ??= true;
  config.checkout.requireLogin ??= false;
  requireValue(typeof config.checkout.enabled === 'boolean' && typeof config.checkout.requireLogin === 'boolean', '下单开关或登录设置无效。');
  return config;
}
