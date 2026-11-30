# AI 与动作检测 · 本地服务

## 一键依赖

```bash
cd backends/pose
python -m venv .venv

# macOS / Linux
source .venv/bin/activate
# Windows
# .venv\Scripts\activate

pip install -r requirements.txt
```

AI 网关需要环境变量 `DEEPSEEK_API_KEY`（仅服务端，不要写进小程序）。姿态 Mock 不需要 Key。

**不要**与 `backends/plaza` 同时占用 8787：组局走 plaza，教练/营养也可走 plaza 的 Node 服务。本目录的 `ai_gateway.py` 只在你不跑 plaza 时使用。

## 启动命令

**姿态 Mock（动作检测，端口 8000）**

```bash
cd backends/pose
source .venv/bin/activate
python pose_server.py
```

健康检查：<http://127.0.0.1:8000/health>  
WebSocket：`ws://127.0.0.1:8000/ws/pose`

真实 RTMPose（与 Mock 同端口，不要同时开）：

```bash
cd vendor/good-gym
pip install -r requirements-server.txt
python app.py
```

**AI 网关（教练 + 营养估算，端口 8787，可选）**

```bash
cd backends/pose
source .venv/bin/activate
python ai_gateway.py
```

健康检查：<http://127.0.0.1:8787/health>

## 说明

- 小程序开发者工具需勾选「不校验合法域名」才能访问本机 HTTP/WS。
- 无 DeepSeek Key 时：教练与营养估算会走小程序本地 fallback，仍可读。
- 无姿态服务时：首页会提示暂时连不上，状态清晰，不卡死。

## 上线怎么部署

本机 `127.0.0.1` **只能开发调试**。上线步骤：

1. 把本目录服务部署到云主机（Docker / 直接跑 uvicorn 均可）。
2. Nginx 反代：`/api/*` → AI 网关，`/ws/pose` → 姿态服务；证书用 HTTPS/WSS。
3. 微信后台配置 request / socket 合法域名。
4. 小程序改 `utils/runtime-config.overrides.js`：`ENV: 'production'`，填入正式 HTTPS 域名。

密钥继续只放服务器 `.env`，不要写进小程序。
