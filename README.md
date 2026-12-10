# 怪兽三角洲俱乐部 H5 复刻

独立运行的 Vue 3 + Vite 前端。以原站手机端为参照，使用已授权的标志、首页素材、分类图标和公开商品内容。默认目录包含采集时公开展示的 186 件商品。

## 在线预览

- [普通 H5 版](https://daolingz46-tech.github.io/monster-club-h5/)
- [微信显示规则预览](https://daolingz46-tech.github.io/monster-club-h5/?channel=wechat#/)
- [内容编辑器](https://daolingz46-tech.github.io/monster-club-h5/#/content)

GitHub Pages 在 `main` 分支更新后构建并发布静态演示。网页编辑器将改动保存在当前浏览器。导出配置后，可以通过更新源码中的 `src/content/site.json` 发布新内容。

## 打开与编辑

```powershell
npm ci
npm run dev -- --port 4177 --strictPort
```

- [普通浏览器预览](http://127.0.0.1:4177/#/)
- [微信显示规则预览](http://127.0.0.1:4177/?channel=wechat#/)
- [店铺内容编辑](http://127.0.0.1:4177/#/content)

普通浏览器与微信内按原站各自的配置显示轮播图和快捷入口。两个预览共用商品和其他店铺配置。编辑入口也在「我的 → 店铺内容编辑」。

「保存预览」应用到当前浏览器。把「导出」得到的 `site.json` 写回 [src/content/site.json](src/content/site.json) 后，可将编辑内容作为构建的默认配置。自有图片可以放在 `public/media` 后填写 `/media/文件名.webp`，也可以填写 HTTPS 图片地址。首屏素材和导航资源已存放在本地，目录中的部分封面使用公开图片地址。

| 编辑区 | 可修改内容 |
| --- | --- |
| 店铺与客服 | 店名、标志、主题、客服、个人页版本文字 |
| 进站确认 | 开关、年龄提示、确认按钮、版本、协议和隐私正文 |
| 首页板块 | 顺序和开关、公告弹窗、轮播图和渠道、通栏图、快捷入口和列数 |
| 商品 | 主分类和子分类、图标、封面、说明、价格、规格、区服、附加服务 |
| 下单与内容 | 下单字段与说明、队友、动态 |

```powershell
npm run build
npm run preview -- --port 4178 --strictPort
```

可部署的静态文件位于 `dist/`。路由使用 URL 的 `#` 片段，可部署在静态服务器的子路径。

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

现场公开目录的分类数量分别为大怪兽 149 件、小怪兽 22 件、纯女专区 15 件。协议和商品说明存为可编辑文本。活动、下载和反馈入口可改成自己的链接。账号、打手列表、实时会话、支付和售后等状态受后端数据驱动，前端预览使用本地订单和反馈草稿。

## 后端接入点

- `src/content/site.json` 为公开配置结构。构建或启动时设置 `VITE_SITE_CONTENT_URL`，店铺会读取同结构的 JSON。`src/content/schema.js` 校验配置、栏目关联和价格。价格统一以人民币分保存。
- `src/orders.js` 当前在浏览器中创建、查询和取消演示订单。正式后台可在这里接入认证、库存、服务计价和订单状态接口。
- 内容编辑器应用本地预览并导入、导出 JSON。管理后台可沿用同一结构保存并发布商家内容。

经典版示例中使用的可替换图片来自 Unsplash。 [Damian Kravchuk 的港口夜景](https://unsplash.com/photos/industrial-port-cranes-illuminated-at-night-over-water-yILKxdQVIl4) · [Patryk Jasiński 的货运码头](https://unsplash.com/photos/busy-shipping-port-with-cranes-and-containers-at-dusk-BQSsGu0he24) · [Unsplash License](https://unsplash.com/license)

## 许可证

本仓库原创前端代码以 [MIT License](LICENSE) 发布。商标、图像、商品内容和第三方素材各自适用其原有授权。
