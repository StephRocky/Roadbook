# Workers 代理部署

## 平台清单

| 平台 | 目录 | 状态 | 备注 |
| --- | --- | --- | --- |
| Cloudflare Workers | `workers/amap-proxy/` | 可用 | 免费额度 10 万次/天，建议绑定自定义域名 |
| 腾讯云（SCF / EdgeOne） | `workers/tencent-amap-proxy/` | 待扩展 | 后续按下方规范新增 |
| 阿里云（FC / ESA） | `workers/aliyun-amap-proxy/` | 待扩展 | 后续按下方规范新增 |

> **新增平台规范**：在 `workers/` 下新建 `<平台>-amap-proxy/` 目录，暴露 `/_AMapService/*` 转发高德并注入 `jscode`，在上表加一行并在下方新增一节部署步骤即可；前端接入方式完全通用。

## 1. Cloudflare Workers（`workers/amap-proxy/`）

### 步骤 1：登录并写入高德安全密钥

```bash
cd workers/amap-proxy
npx wrangler login
npx wrangler secret put AMAP_SECURITY_CODE
```

粘贴高德 Web 端（JS API）的 **安全密钥（jscode）** 后回车。

### 步骤 2：改 `wrangler.toml`

```toml
[vars]
ALLOWED_ORIGINS = "https://你的前端域名,http://localhost:5173"
DAILY_SEARCH_LIMIT = "15"
```

- `ALLOWED_ORIGINS`：允许访问的前端域名，逗号分隔，末尾不加 `/`。
- `DAILY_SEARCH_LIMIT`：单 IP 每日检索上限。

### 步骤 3：部署与验证

```bash
npx wrangler deploy
```

1. 在 Cloudflare 控制台 → **Workers & Pages** → `roadbook-amap-proxy` → **Settings → Domains & Routes** 添加自定义域名（如 `amap-proxy.你的域名`）。
2. 访问 `https://你的代理域名/health`，返回 `{"ok":true,"service":"roadbook-amap-proxy"}` 即生效。

### 绑定 KV 做跨节点近似限流

当前仓库示例配置已经绑定 KV。自行部署时请使用自己的命名空间，已有绑定时替换 ID，避免重复添加。下列片段用于还没有绑定的配置。KV 并发读写可能漏计或失败，不适合严格计费。免费套餐另有限制，详见[运营成本与指标](../docs/operations/02-costs.md)。

```bash
npx wrangler kv namespace create RATE_LIMIT_KV
```

将输出的 `id` 填入 `wrangler.toml` 后重新执行 `npx wrangler deploy`：

```toml
[[kv_namespaces]]
binding = "RATE_LIMIT_KV"
id = "替换为输出的id"
```

## 2. 接入前端（所有平台通用）

在项目根目录创建 `.env.local`（或在部署平台填构建环境变量）：

```bash
VITE_AMAP_PUBLIC_KEY=你的高德Web端Key
VITE_AMAP_SERVICE_HOST=https://你的代理域名/_AMapService
```

`VITE_AMAP_SERVICE_HOST` 末尾必须为 `/_AMapService`（不要多加 `/`），修改后重启或重新构建前端。

## 3. 常见报错

| 报错 | 处理 |
| --- | --- |
| `403 Origin not allowed` | 检查 `ALLOWED_ORIGINS` 与浏览器地址栏协议、域名、端口是否完全一致 |
| `AMAP_SECURITY_CODE is not configured` | 重新执行 `npx wrangler secret put AMAP_SECURITY_CODE` |
| `DAILY_QUERY_OVER_LIMIT` | 单 IP 今日次数用完，调大 `DAILY_SEARCH_LIMIT` 或在前端设置中填个人 Key |
