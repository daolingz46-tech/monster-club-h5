# 怪兽三角洲俱乐部 H5 复刻

Vue 3 + Vite 手机店铺，配套 Node.js 管理后台和 SQLite 数据库。以原站手机端为参照，使用已授权的标志、首页素材、分类图标和公开商品内容。初始目录包含采集时公开展示的 186 件商品。

## 在线预览

- [普通 H5 版](https://daolingz46-tech.github.io/monster-club-h5/)
- [微信显示规则预览](https://daolingz46-tech.github.io/monster-club-h5/?channel=wechat#/)
- [在线内容编辑演示](https://daolingz46-tech.github.io/monster-club-h5/#/content)

GitHub Pages 在 `main` 分支更新后构建并发布静态演示。网页编辑器将改动保存在当前浏览器。导出配置后，可以通过更新源码中的 `src/content/site.json` 发布新内容。

## 在本机运行店铺和后台

使用 Node.js 22.13 或更新的版本。首次启动时会从 `src/content/site.json` 初始化店铺配置。

```powershell
npm ci
npm run build
npm start
```

- [本机店铺](http://127.0.0.1:4180/)
- [本机微信显示规则预览](http://127.0.0.1:4180/?channel=wechat#/)
- [本机店铺管理后台](http://127.0.0.1:4180/#/admin)

首次打开后台时创建管理员。打开「店铺内容」，改完后点击「保存草稿」。检查草稿后点击「发布到店铺」，打开店铺的访客会自动收到更新。管理后台支持导入、导出 JSON 和上传 PNG、JPEG、WebP、GIF 图片。每张图片上限为 12 MB。

订单、反馈、账号、店铺配置及上传图片默认保存在 `.club-data/`。可用 `CLUB_DATA_DIR` 指定独立目录。迁移或备份时须纳入数据库和 `uploads/`。只有与当前买家会话关联的访客或登录账号可以读取自己的订单与反馈。

| 编辑区 | 可修改内容 |
| --- | --- |
| 店铺与客服 | 店名、标志、主题、客服、打手招募链接、个人页版本文字 |
| 进站确认 | 开关、年龄提示、确认按钮、版本、协议和隐私正文 |
| 首页板块 | 顺序和开关、公告弹窗、轮播图和渠道、通栏图、快捷入口和列数 |
| 移动导航 | 文字、顺序、显隐、常态和选中图标 |
| 商品 | 主分类和子分类、图标、封面、说明、价格、规格、区服、附加服务、上下架 |
| 下单 | 是否接单、是否要求登录、字段文字与下单须知 |
| 队友和公告 | 打手资料、头像、分组、可预约状态、俱乐部动态、官方消息 |

## 前端开发与静态预览

```powershell
npm run dev -- --port 4177 --strictPort
```

[本机静态内容编辑器](http://127.0.0.1:4177/#/content) 的「保存预览」应用到当前浏览器。将导出的 `site.json` 写回 `src/content/site.json` 可以更改静态构建的默认配置。可使用 `VITE_SITE_CONTENT_URL` 为静态前端指定同结构的配置来源。

```powershell
npm run build
npm run preview -- --port 4178 --strictPort
```

静态文件位于 `dist/`。路由使用 URL 的 `#` 片段，可部署在静态服务器的子路径。静态版的演示订单与反馈保存在当前浏览器。

## REA 拆解依据

用本机 REA 7.1.0 解析原站公开发布的 uni-app H5 构建文件，并在内置浏览器比对 390 像素宽度的进站页。首页和底部导航另用原发布包、公开配置和本地测试响应在隔离浏览器回放，核对控件顺序、尺寸、普通 H5 与微信的显示规则。 [原站](https://gssjzdj.gsyy43.com/h5/da21319804dc4bd2a446a391e29df512/#/) · [REA CLI 文档](https://github.com/morluto/rea/blob/main/docs/getting-started/cli.md)

| 原站结构 | 本地页面 |
| --- | --- |
| 年龄提示、协议、进入确认 | `#/pages/gate/gate` 和协议页 |
| 搜索、公告、渠道轮播、通栏图、快捷入口、两级分类、商品卡 | `#/` |
| 全部游戏的综合和排行榜 | `#/services` |
| 商品说明、选规格、联系客服、分享、下单 | `#/services/:id` |
| 确认订单、数字编码 ID、游戏区服、备注、总额 | `#/checkout/:id` |
| 打手、消息、我的、登录和订单列表 | `#/members`、`#/messages`、`#/me`、`#/login`、`#/orders` |

现场公开目录的分类数量分别为大怪兽 149 件、小怪兽 22 件、纯女专区 15 件。普通浏览器与微信内共用目录，分别使用各自配置的轮播图和快捷入口。

## 功能验收

| 功能 | 当前实现 |
| --- | --- |
| 内容发布 | 管理员保存草稿、上传图片，发布后已打开的店铺会自动更新 |
| 买家下单 | 选择商品、规格、数量、区服和附加服务。后台复核价格，保存订单，重复提交同一请求时返回已有订单 |
| 履约 | 后台接单、派单、标为服务中、结单或取消。买家可在接单前取消 |
| 会话与反馈 | 买家和后台双向发送订单消息，提交问题与订单投诉，后台处理回复 |
| 手机号登录 | 已实现验证码校验、登录和会话。真实短信发送需要短信服务 |
| 排行榜 | 当前按店铺配置中的销量文字排序。正式统计口径及历史销量可按运营要求接入 |
| 支付相关 | 待接入实际收款、支付通知、退款、余额与结算 |
| 打手工作台 | 当前由管理员派单。打手独立登录、抢单或接单、分成与可见范围有待确定 |

运行 `npm run test:server` 可检查草稿与发布隔离、实时事件、数据持久化、订单计价和归属、派单与售后、验证码登录。

## Cloudflare 部署

Cloudflare 版用 Workers 托管前端和接口，用专属 Durable Object 保存配置、订单、账号和上传图片。正式域名配置为 `club.musetoken.store`，访客通过 WebSocket 接收内容更新。[Cloudflare 部署步骤](docs/cloudflare.md)

## 上线需要的资料

1. **部署**。Cloudflare 版使用专属 Worker 和自定义域名。自建 Node.js 服务时需要持久化磁盘、HTTPS 和 `CLUB_ORIGIN`，配置示例见 [.env.example](.env.example)。两种方式首次上线时均用一次性的 `CLUB_SETUP_TOKEN` 创建管理员。
2. **登录**。确认短信服务商、验证码签名、模板与授权。现有发送接口向 `CLUB_SMS_WEBHOOK_URL` 发送 JSON 请求，包含 `phone`、`code` 和 `expiresInSeconds`，支持 `CLUB_SMS_WEBHOOK_TOKEN` Bearer 认证。设置随机 `CLUB_OTP_SECRET` 可在服务重启后继续校验有效期内的验证码。`CLUB_DEV_SMS=1` 适用于本机联调。
3. **收款与履约**。确认微信内和普通浏览器的收款方式、对应商户和联调权限，以及付款、取消、退款、派单、结单、抽成和结算规则。若要启用员工账号，给出打手、客服、管理员各自可见及可操作的范围。
4. **正式店铺资料**。确认店名、标志、客服和招募链接、服务清单和价格、协议和隐私正文、活动及下载链接。若需要核对原站登录后的业务，用获授权的测试账号、页面录屏或接口文档进行对照。

服务器和服务商的密钥、支付材料通过托管平台的密钥配置录入。`CLUB_SETUP_TOKEN` 至少 24 个字符，创建管理员后可以从运行环境移除。SQLite 和上传目录需要在服务更新时保留。

经典版示例中使用的可替换图片来自 Unsplash。 [Damian Kravchuk 的港口夜景](https://unsplash.com/photos/industrial-port-cranes-illuminated-at-night-over-water-yILKxdQVIl4) · [Patryk Jasiński 的货运码头](https://unsplash.com/photos/busy-shipping-port-with-cranes-and-containers-at-dusk-BQSsGu0he24) · [Unsplash License](https://unsplash.com/license)

## 许可证

本仓库原创前端及后台代码以 [MIT License](LICENSE) 发布。商标、图像、商品内容和第三方素材各自适用其原有授权。
