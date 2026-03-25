// EggClaw - Web UI Server

import express, { Request, Response, Application } from 'express'
import path from 'path'
import { JobQueue } from '../jobs/queue'
import { ContextManager } from '../context/manager'
import { ClaudeAgent } from '../agent/claude'
import { EggClawConfig } from '../utils/config'

const PUBLIC_DIR = path.resolve(__dirname, '../../src/web/public')

export interface EggClawApp extends Application {
  setFeishuHandler: (handler: (body: unknown) => void) => void
}

export function createWebServer(
  config: EggClawConfig,
  jobQueue: JobQueue,
  contextManager: ContextManager,
  agent: ClaudeAgent
): EggClawApp {
  const app = express() as unknown as EggClawApp
  app.use(express.json())
  app.use(express.static(PUBLIC_DIR))

  // ============ API Routes ============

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

  app.post('/api/chat', async (req: Request, res: Response) => {
    const { message } = req.body
    if (!message || typeof message !== 'string') {
      res.status(400).json({ error: 'message is required and must be a string' })
      return
    }
    try {
      const reply = await agent.chat(message)
      res.json({ reply, contextUsage: contextManager.usagePercent() })
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : String(err) })
    }
  })

  app.get('/api/jobs', (_req: Request, res: Response) => {
    res.json(jobQueue.getStats())
  })

  app.delete('/api/jobs/:id', (req: Request, res: Response) => {
    const cancelled = jobQueue.cancelJob(String(req.params.id))
    res.json({ success: cancelled })
  })

  app.get('/api/context', (_req: Request, res: Response) => {
    res.json({
      stats: contextManager.getStats(),
      healthBar: contextManager.healthBar(),
    })
  })

  // 🔴 Fix #1: Feishu Webhook 正确挂载
  let feishuWebhookHandler: ((body: unknown) => void) | null = null

  app.setFeishuHandler = (handler: (body: unknown) => void) => {
    feishuWebhookHandler = handler
  }

  app.post('/webhook/feishu', (req: Request, res: Response) => {
    const body = req.body
    if (body.type === 'url_verification') {
      res.json({ challenge: body.challenge })
      return
    }
    if (feishuWebhookHandler) {
      feishuWebhookHandler(body)
    }
    res.json({ code: 0 })
  })

  app.get('/', (_req: Request, res: Response) => {
    res.sendFile(path.join(PUBLIC_DIR, 'index.html'))
  })

  return app
}
