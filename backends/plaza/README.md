# AI体育 · 线上 API 服务

小程序**不能**用 `127.0.0.1`。正式上线需要把本服务部署到 **HTTPS 域名**，并在微信公众平台配置合法域名。

## 本服务提供的接口

| 路径 | 用途 | 小程序配置项 |
|------|------|--------------|
| `GET /health` | 健康检查 | — |
| `GET/POST /api/activities*` | 广场组局同步 | `apiBase` |
| `GET/POST /api/rooms/:id/messages` | 组局/马上约聊天 | `apiBase` |
| `POST /api/match/*` | 马上约匹配 | `apiBase` |
| `POST /api/chat` | AI 教练 | `aiCoachApi` |
| `POST /api/nutrition/estimate` | 营养 AI 估算 | `nutritionEstimateApi` |
| `POST /api/auth/login` | 手机号登录 | `loginApi` |

动作检测 WebSocket（`poseSocket`）需**单独部署** Python 姿态服务（默认 `ws://127.0.0.1:8000/ws/pose`），与本 Node 服务分开。

本地只演示找搭子/组局时，可用轻量 Python 服务（同样写 `backends/plaza/data/plaza-state.json`，重启可保留）：

```bash
cd backends/plaza
npm run plaza
# 等价于：python3 plaza_server.py
```

`plaza_server.py` 覆盖组局、聊天、马上约；不含 DeepSeek / 登录。需要 AI 或登录时改用下方 Node 服务（端口同为 8787，不要同时开两个）。

---

## 一、本地开发

```bash
cd backends/plaza
cp .env.example .env   # 若还没有 .env
# 编辑 .env，填入 DEEPSEEK_API_KEY
npm install
npm run dev
```

浏览器访问：http://127.0.0.1:8787/health

小程序端保持 `utils/runtime-config.overrides.js` 中 `ENV = 'development'`（默认），会请求：

- `http://127.0.0.1:8787`（组局 / 马上约 / 聊天）
- `http://127.0.0.1:8787/api/chat`
- `http://127.0.0.1:8787/api/nutrition/estimate`

微信开发者工具 → **详情 → 本地设置 → 不校验合法域名**。

开发环境下登录仍走本地 mock；AI 走本 server + DeepSeek。

---

## 二、上线前小程序配置

1. 编辑仓库已带的覆盖文件（可提交，不含密钥）：

```bash
# 仓库根目录
# 已有 utils/runtime-config.overrides.js；若误删可从 example 复制
cp utils/runtime-config.overrides.example.js utils/runtime-config.overrides.js
```

2. 编辑 `utils/runtime-config.overrides.js`：

```js
module.exports = {
  ENV: 'production',
  productionBase: 'https://api.你的域名.com',
}
```

3. **不要**在生产环境于小程序内配置 DeepSeek Key。生产环境 AI 只走线上服务，Key 只放在 `backends/plaza/.env`。

4. 重新上传小程序代码并提交审核。

---

## 三、部署 server 到云（示例流程）

### 1. 准备

- 一台云服务器（腾讯云 / 阿里云等）
- 已备案域名，例如 `api.example.com`
- Nginx + HTTPS 证书（Let’s Encrypt 或云厂商免费证书）

### 2. 上传代码并安装

```bash
cd backends/plaza
npm install --production
```

### 3. 配置环境变量 `.env`

```env
PORT=8787
DEEPSEEK_API_KEY=sk-xxx
MOCK_LOGIN=false
WX_APP_ID=你的小程序AppID
WX_APP_SECRET=你的小程序AppSecret
```

### 4. 用 PM2 守护进程

```bash
npm install -g pm2
pm2 start src/index.js --name ai-sports-api
pm2 save
```

### 5. Nginx 反向代理（示例）

```nginx
server {
  listen 443 ssl;
  server_name api.example.com;

  ssl_certificate     /path/to/fullchain.pem;
  ssl_certificate_key /path/to/privkey.pem;

  location / {
    proxy_pass http://127.0.0.1:8787;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
  }
}
```

### 6. 微信公众平台

登录 [微信公众平台](https://mp.weixin.qq.com/) → **开发管理 → 开发设置 → 服务器域名**：

| 类型 | 填写 |
|------|------|
| request 合法域名 | `https://api.example.com` |
| socket 合法域名 | `wss://姿态服务域名`（动作检测单独配置） |

注意：必须是 **HTTPS**，不能填 IP，不能带路径。

---

## 四、接口说明

### POST /api/chat

请求：

```json
{ "question": "深蹲膝盖内扣怎么办？" }
```

响应：

```json
{ "answer": "...", "mode": "remote" }
```

### POST /api/nutrition/estimate

请求：

```json
{
  "meal": {
    "name": "黄焖鸡",
    "note": "半份米饭",
    "kcal": "",
    "protein": "",
    "carb": "",
    "fat": ""
  }
}
```

响应：

```json
{
  "name": "黄焖鸡米饭",
  "kcal": 650,
  "protein": 32,
  "carb": 70,
  "fat": 24,
  "note": "按常规份量估算",
  "confidence": "medium",
  "mode": "remote"
}
```

### POST /api/auth/login

请求：

```json
{ "phoneCode": "微信 getPhoneNumber 返回的 code", "wxCode": "wx.login 返回的 code" }
```

响应：

```json
{ "phone": "13800138000" }
```

`MOCK_LOGIN=true` 时返回模拟手机号，便于本地调试。

---

## 五、上线检查清单

- [ ] `runtime-config.overrides.js` 中 `ENV` 为 `production`
- [ ] `productionBase` 为真实 HTTPS 域名
- [ ] 服务器 `.env` 已配置 `DEEPSEEK_API_KEY`
- [ ] 正式登录：`MOCK_LOGIN=false` 且配置微信 AppID / AppSecret
- [ ] 微信公众平台已配置 request 合法域名
- [ ] `/health` 可访问
- [ ] 小程序内 AI 教练、饮食估算、登录各测一遍
- [ ] 动作检测：单独部署姿态服务并配置 `wss://` 域名

---

## 六、费用与安全

- DeepSeek 按调用量计费，建议在 DeepSeek 控制台设置用量告警。
- **切勿**把 API Key 打进小程序包；只放在服务器 `.env`。
- 若 Key 曾泄露，请到 DeepSeek 控制台轮换密钥。
