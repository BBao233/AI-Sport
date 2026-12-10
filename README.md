# AI体育

微信小程序 + 组局服务 + 姿态服务。小程序工程在**仓库根目录**（`app.json` / `project.config.json` 保持有效），后端和第三方源码收在明确目录里。

```
app.json / project.config.json   微信工程入口（不要挪走）
pages/  package-extra/           小程序页面（主包 / 分包）
utils/  components/  assets/     小程序运行时
backends/plaza/                  组局广场（默认 8787）
backends/pose/                   姿态 Mock + 可选 AI 网关
vendor/good-gym/                 第三方 RTMPose 真实姿态服务
tools/                           测试脚本与 HTML 预览（不进小程序包）
```

## 克隆

公开仓库，请用 **HTTPS**（未配置 GitHub SSH 公钥时，`git@github.com:` 会 `Permission denied (publickey)`）。`main` 历史已改写去掉 ONNX 和演示 GIF；旧目录不能 `git pull`，删掉后重新 clone。

```bash
git clone https://github.com/BBao233/AI-Sport.git
```

不要提交 `backends/plaza/.env`、密钥、ONNX 权重、演示 GIF、`node_modules`。姿态模型由 rtmlib 在首次运行时下载。演示动图见上游 Good-GYM，不进本仓库。

## 用微信开发者工具打开

1. 打开[微信开发者工具](https://developers.weixin.qq.com/miniprogram/dev/devtools/download.html)
2. **导入项目**，目录选**本仓库根**（能看到 `app.json` 和 `project.config.json`）
3. AppID 可用测试号，或填 `project.config.json` 里的 `appid`
4. 详情 → 本地设置 → 勾选 **不校验合法域名、web-view（业务域名）、TLS 版本以及 HTTPS 证书**（本机 `127.0.0.1` 必需）

`project.config.json` 已忽略 `backends/`、`vendor/`、`tools/`，它们不会打进小程序包。

## 启动组局 plaza（8787）

找搭子 / 广场 / 马上约依赖这个端口。二选一，**不要同时开**：

**轻量 Python（只组局，无需 npm）**

```bash
python3 backends/plaza/plaza_server.py
```

**Node（组局 + AI 教练 + 登录）**

```bash
cd backends/plaza
cp .env.example .env    # 填 DEEPSEEK_API_KEY；开发可保持 MOCK_LOGIN=true
npm install
npm run dev             # 或 npm run plaza 只跑 Python 组局
```

健康检查：<http://127.0.0.1:8787/health>

小程序开发环境默认请求 `http://127.0.0.1:8787`（见 `utils/runtime-config.js`）。上线前改 `utils/runtime-config.overrides.js`（可提交，不是密钥）：把 `ENV` 设为 `production`，并填写 HTTPS `productionBase`。

## 启动姿态 pose（8000）

首页动作检测走 WebSocket `ws://127.0.0.1:8000/ws/pose`。二选一，**不要同时开**：

**Mock（联调失败态 / 成功态，无模型）**

```bash
cd backends/pose
python -m venv .venv
source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -r requirements.txt
python pose_server.py
```

**真实 RTMPose**

```bash
cd vendor/good-gym
pip install -r requirements-server.txt
python app.py
```

健康检查：<http://127.0.0.1:8000/health>

`backends/pose/ai_gateway.py` 也监听 8787，只在**不跑 plaza** 时使用。日常开发：plaza 8787 + pose 8000。

## 测试

```bash
node tools/test-buddy-experience.js
node tools/test-mine-experience.js
node tools/test-record-experience.js
```

HTML 预览稿在 `tools/previews/`，用浏览器打开即可。

## 更多

- 组局部署、合法域名、DeepSeek：`backends/plaza/README.md`
- 姿态 / AI 网关：`backends/pose/README.md`
- Good-GYM 上游：https://github.com/yo-WASSUP/Good-GYM
