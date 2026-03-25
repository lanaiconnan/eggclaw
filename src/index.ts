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

  // 1. 加载配置
  const config = loadConfig()
  console.log(`[Config] Model: ${config.anthropic.model}`)
  console.log(`[Config] Feishu: ${config.feishu.enabled ? '✅ enabled' : '⭕ disabled'}`)
  console.log(`[Config] Server: http://${config.server.host}:${config.server.port}`)
  console.log()

  // 2. 初始化 Context Manager（GSD P0）
  const contextManager = new ContextManager('eggclaw-main', 100000)
  console.log('[Context] Manager initialized')

  // 3. 初始化 AI Agent
  const agent = new ClaudeAgent(config, contextManager)
  console.log('[Agent] Claude initialized')

  // 4. 初始化 Jobs Queue（带 Verify 条件）
  const jobQueue = new JobQueue(config.jobs.maxConcurrent)
  jobQueue.start()
  console.log('[Jobs] Queue started')

  // 注册启动健康检查 Job
  const healthJob = new JobBuilder('startup-health', '启动健康检查')
    .withPriority(JobPriority.High)
    .withTag('startup')
    .withTag('health')
    .verifyOutputContains('服务就绪', 'ready')
    .build(async () => {
      await new Promise(r => setTimeout(r, 100))
      return 'EggClaw is ready ✅'
    })
  jobQueue.enqueue(healthJob)

  // 5. 初始化飞书通道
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
    console.log('[Feishu] Channel initialized')
  }

  // 6. 启动 Web Server
  const app = createWebServer(config, jobQueue, contextManager, agent)
  app.listen(config.server.port, config.server.host, () => {
    console.log()
    console.log('═══════════════════════════════════════════════════════════')
    console.log(`🥚 EggClaw is running!`)
    console.log()
    console.log(`   Web UI:  http://${config.server.host}:${config.server.port}`)
    console.log(`   API:     http://${config.server.host}:${config.server.port}/api/status`)
    console.log()
    console.log(`   Context: ${contextManager.healthBar()}`)
    console.log('═══════════════════════════════════════════════════════════')
    console.log()
    console.log('Press Ctrl+C to stop')
  })
}

main().catch(err => {
  console.error('Fatal error:', err)
  process.exit(1)
})
