# 俱乐部的 Cloudflare 部署

俱乐部使用 `club.musetoken.store`。这个主机名绑定 `monster-club-storefront` Worker，前端静态文件和同域接口一起部署。俱乐部的 SQLite、上传图片和实时连接都保存在专属 Durable Object。[Workers 自定义域名](https://developers.cloudflare.com/workers/configuration/routing/custom-domains/) · [Durable Objects SQLite](https://developers.cloudflare.com/durable-objects/api/sqlite-storage-api/)

`musetoken.store` 继续绑定商城 Worker。未来加子域名时，为每个站点选一个确切的主机名和独立的 Worker、数据库、上传存储和密钥。两个站点的登录 Cookie 各自绑定所在的主机名。子域名会公开显示所属主域名，并消耗 Cloudflare 区域的 DNS 记录配额。[Cloudflare DNS 记录配额](https://developers.cloudflare.com/dns/manage-dns-records/#dns-records-quota)

## 构建与部署

```sh
npm ci
npm run build
npm run test:server
npx wrangler deploy --dry-run
```

本地可以运行 `npm run dev:cloudflare` 验证 Cloudflare 版。联调管理员初始化令牌可以放在已忽略的 `.dev.vars` 文件中。

在具有目标区域访问权限的 Cloudflare 账户执行部署。首次部署用 Cloudflare 密钥设置 `CLUB_SETUP_TOKEN`，由随机生成的至少 24 个字符组成。`wrangler deploy --secrets-file` 可以从私有 JSON 文件同时载入 Worker 密钥。创建管理员后可以删除初始化密钥。

```sh
npx wrangler deploy --secrets-file /private/path/club-secrets.json
```

[`wrangler.jsonc`](../wrangler.jsonc) 只配置俱乐部主机名。Cloudflare 为这个主机名创建所需记录和证书。后续发布代码时保留 Worker、Durable Object 类名和绑定名，既有数据可以继续读取。新增配置和图片日常通过后台发布。

## 内容验收

1. 打开 `https://club.musetoken.store/`，并在另一浏览器打开 `https://club.musetoken.store/#/admin`。
2. 使用线上管理员账号进入「店铺内容」。改一个访客能看到的字段，保存草稿。访客窗口此时仍显示先前发布的版本。
3. 点击「发布到店铺」，确认访客窗口自动显示新的值。连接中断时，前端每 5 秒检查发布版本。图片上传会生成与文件内容匹配的新地址。[Cloudflare WebSocket](https://developers.cloudflare.com/durable-objects/best-practices/websockets/)

## 迁移内容

可从本机后台导出店铺配置，在云端后台导入后发布。使用本机上传地址的图片需要在云端重新上传并替换；仓库内置素材会随构建一起部署。云端为独立店铺账号和订单库，正式管理员在云端首次创建。
