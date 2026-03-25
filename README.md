# 🥚 EggClaw

> Lightweight AI Assistant · TypeScript · Jobs System · GSD Patterns

## Features

- 🤖 **Claude AI** — 通用 AI 对话
- 📱 **飞书集成** — 飞书机器人收发消息
- 🌐 **Web UI** — 简洁的浏览器界面
- ⚙️ **Jobs System** — 优先级队列 + Verify 条件（来自 XiaoClaw）
- 🧠 **Context Manager** — 防止 Context Rot（来自 GSD P0）

## Quick Start

```bash
# 1. 安装依赖
npm install

# 2. 配置环境变量
cp .env.example .env
# 编辑 .env，填入 ANTHROPIC_API_KEY

# 3. 启动
npm run dev

# 4. 打开浏览器
open http://localhost:3000
```

## 飞书集成

1. 在 `.env` 中填入飞书配置
2. 设置 `FEISHU_ENABLED=true`
3. 在飞书开放平台配置 Webhook：`http://your-server:3000/webhook/feishu`

## Project Structure

```
src/
├── index.ts          # 入口
├── agent/claude.ts   # Claude AI
├── channels/feishu.ts # 飞书通道
├── context/manager.ts # Context Manager (GSD P0)
├── jobs/queue.ts     # Jobs System + Verify
├── web/server.ts     # Express Web Server
└── web/public/       # Web UI
```

---

**🦞 Deep Sea Team**
