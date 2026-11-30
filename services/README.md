# AI 与动作检测 · 本地服务

## 一键依赖

```bash
cd services
python -m venv .venv

# Windows
.venv\Scripts\activate
pip install -r requirements.txt
copy .env.example .env
```

编辑 `.env`，填入 `DEEPSEEK_API_KEY`（仅服务端）。

## 启动命令

**终端 1 · AI 网关（教练 + 营养估算）**

```bash
cd services
.venv\Scripts\activate
python ai_gateway.py
```

健康检查：<http://127.0.0.1:8787/health>

**终端 2 · 姿态 Mock（动作检测）**

```bash
cd services
.venv\Scripts\activate
python pose_server.py
```

健康检查：<http://127.0.0.1:8000/health>  
WebSocket：`ws://127.0.0.1:8000/ws/pose`

## 说明

- 小程序开发者工具需勾选「不校验合法域名」才能访问本机 HTTP/WS。
- 无 DeepSeek Key 时：教练与营养估算会走小程序本地 fallback，仍可读。
- 无姿态服务时：首页会提示暂时连不上，状态清晰，不卡死。

## 上线怎么部署

本机 `127.0.0.1` **只能开发调试**。上线步骤：

1. 把本目录服务部署到云主机（Docker / 直接跑 uvicorn 均可）。
2. Nginx 反代：`/api/*` → AI 网关，`/ws/pose` → 姿态服务；证书用 HTTPS/WSS。
3. 微信后台配置 request / socket 合法域名。
4. 小程序改 `utils/ai-config.js`：`useProd = true`，填入正式域名。

密钥继续只放服务器 `.env`，不要写进小程序。
