// EggClaw - Main Entry Point
// 🥚 Lightweight AI Assistant

import dotenv from 'dotenv'
dotenv.config()

import { loadConfig } from './utils/config'
import { ContextManager } from './context/manager'
import { ClaudeAgent } from './agent/claude'
import { JobQueue, JobBuilder, JobPriority } from './jobs/queue'
import { FeishuChannel } from './channels/feishu'
import { createWebServer } from './web/server'

async function main() {
  console.log('═══════════════════════════════════════════════════════════')
  console.log('🥚 EggClaw v0.1.0 - Starting...')
  console.log('═══════════════════════════════════════════════════════════')
  console.log()

  const config = loadConfig()
  console.log(`[Config] Model: ${config.anthropic.model}`)
  console.log(`[Config] Feishu: ${config.feishu.enabled ? '✅ enabled' : '⭕ disabled'}`)
  console.log(`[Config] Server: http://${config.server.host}:${config.server.port}`)
  console.log()

  const contextManager = new ContextManager('eggclaw-main', 100000)
  console.log('[Context] Manager initialized')

  // 🔴 Fix #4: API Key 检查提前，启动时就报错
  const agent = new ClaudeAgent(config, contextManager)
  console.log('[Agent] Claude initialized')

  const jobQueue = new JobQueue(config.jobs.maxConcurrent)
  jobQueue.start()
  console.log('[Jobs] Queue started')

  const healthJob = new JobBuilder('startup-health', '启动健康检查')
    .withPriority(JobPriority.High)
    .withTag('startup')
    .verifyOutputContains('服务就绪', 'ready')
    .build(async () => {
      await new Promise(r => setTimeout(r, 50))
      return 'EggClaw is ready ✅'
    })
  jobQueue.enqueue(healthJob)

  const app = createWebServer(config, jobQueue, contextManager, agent)

  // 🔴 Fix #1: 飞书通道正确挂载到 Webhook
  if (config.feishu.enabled) {
    const feishu = new FeishuChannel(config)
    feishu.onReceive(async (msg) => {
      console.log(`[Feishu] Message from ${msg.from}: ${msg.content}`)
      try {
        const reply = await agent.chat(msg.content)
        await feishu.sendText(msg.from, reply)
      } catch (err) {
        console.error(`[Feishu] Error: ${err}`)
      }
    })
    // 将飞书 webhook 处理器注册到 Web Server
    app.setFeishuHandler((body: unknown) => feishu.handleWebhook(body))
    console.log('[Feishu] Channel initialized & webhook registered')
  }

  const server = app.listen(config.server.port, config.server.host, () => {
    console.log()
    console.log('═══════════════════════════════════════════════════════════')
    console.log('🥚 EggClaw is running!')
    console.log()
    console.log(`   Web UI:  http://${config.server.host}:${config.server.port}`)
    console.log(`   API:     http://${config.server.host}:${config.server.port}/api/status`)
    console.log()
    console.log(`   Context: ${contextManager.healthBar()}`)
    console.log('═══════════════════════════════════════════════════════════')
    console.log()
    console.log('Press Ctrl+C to stop')
  })

  // 🟢 Fix #8: Graceful shutdown
  const shutdown = () => {
    console.log('\n[EggClaw] Shutting down gracefully...')
    jobQueue.stop()
    server.close(() => {
      console.log('[EggClaw] Server closed. Bye! 🥚')
      process.exit(0)
    })
    setTimeout(() => process.exit(1), 5000)
  }

  process.on('SIGINT', shutdown)
  process.on('SIGTERM', shutdown)
}

main().catch(err => {
  console.error('Fatal error:', err)
  process.exit(1)
})
