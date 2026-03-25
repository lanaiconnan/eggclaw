// EggClaw - Web UI Server
// Express + 简单 Web UI

import express, { Request, Response } from 'express'
import path from 'path'
import { JobQueue } from '../jobs/queue'
import { ContextManager } from '../context/manager'
import { ClaudeAgent } from '../agent/claude'
import { EggClawConfig } from '../utils/config'

export function createWebServer(
  config: EggClawConfig,
  jobQueue: JobQueue,
  contextManager: ContextManager,
  agent: ClaudeAgent
) {
  const app = express()
  app.use(express.json())
  app.use(express.static(path.join(__dirname, 'public')))

  // ============ API Routes ============

  // 状态
  app.get('/api/status', (_req: Request, res: Response) => {
    res.json({
      name: config.name,
      version: config.version,
      status: 'running',
      uptime: process.uptime(),
      context: contextManager.getStats(),
      jobs: jobQueue.getStats(),
      feishu: { enabled: config.feishu.enabled },
    })
  })

  // 对话
  app.post('/api/chat', async (req: Request, res: Response) => {
    const { message } = req.body
    if (!message) {
      res.status(400).json({ error: 'message is required' })
      return
    }

    try {
      const reply = await agent.chat(message)
      res.json({ reply, contextUsage: contextManager.usagePercent() })
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : String(err) })
    }
  })

  // Jobs 列表
  app.get('/api/jobs', (_req: Request, res: Response) => {
    res.json(jobQueue.getStats())
  })

  // 取消 Job
  app.delete('/api/jobs/:id', (req: Request, res: Response) => {
    const cancelled = jobQueue.cancelJob(req.params.id)
    res.json({ success: cancelled })
  })

  // Context 状态
  app.get('/api/context', (_req: Request, res: Response) => {
    res.json({
      stats: contextManager.getStats(),
      healthBar: contextManager.healthBar(),
    })
  })

  // Feishu Webhook
  app.post('/webhook/feishu', (req: Request, res: Response) => {
    const body = req.body

    // 飞书验证挑战
    if (body.type === 'url_verification') {
      res.json({ challenge: body.challenge })
      return
    }

    res.json({ code: 0 })
  })

  // 首页 → 返回 Web UI
  app.get('/', (_req: Request, res: Response) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'))
  })

  return app
}
