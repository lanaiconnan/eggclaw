// EggClaw - Claude AI Agent

import Anthropic from '@anthropic-ai/sdk'
import { ContextManager } from '../context/manager'
import { EggClawConfig } from '../utils/config'

export class ClaudeAgent {
  private client: Anthropic
  private config: EggClawConfig
  private context: ContextManager

  constructor(config: EggClawConfig, context: ContextManager) {
    // 🔴 Fix #4: 初始化时检查 API Key
    if (!config.anthropic.apiKey) {
      throw new Error(
        'ANTHROPIC_API_KEY is not set. Please add it to your .env file.'
      )
    }
    this.config = config
    this.context = context
    this.client = new Anthropic({ apiKey: config.anthropic.apiKey })
  }

  async chat(userMessage: string): Promise<string> {
    this.context.addUserMessage(userMessage)
    const history = this.context.getRecentMessages(20)

    try {
      const response = await this.client.messages.create({
        model: this.config.anthropic.model,
        max_tokens: this.config.anthropic.maxTokens,
        system: `你是 EggClaw，一个轻量级 AI 助手。你聪明、简洁、有帮助。
当前时间: ${new Date().toLocaleString('zh-CN')}
Context 使用率: ${this.context.usagePercent()}%`,
        messages: history,
      })

      const content = response.content[0]
      if (content.type !== 'text') return '(非文本响应)'

      const reply = content.text
      this.context.addAssistantMessage(reply)
      return reply
    } catch (err) {
      const error = err instanceof Error ? err.message : String(err)
      console.error(`[Agent] Claude error: ${error}`)
      throw new Error(`AI 响应失败: ${error}`)
    }
  }

  async summarize(text: string): Promise<string> {
    const response = await this.client.messages.create({
      model: this.config.anthropic.model,
      max_tokens: 500,
      messages: [{ role: 'user', content: `请用 3-5 句话总结以下内容：\n\n${text}` }],
    })
    const content = response.content[0]
    return content.type === 'text' ? content.text : ''
  }
}
