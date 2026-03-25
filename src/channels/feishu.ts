// EggClaw - Feishu Channel

import * as lark from '@larksuiteoapi/node-sdk'
import { EggClawConfig } from '../utils/config'
import { Message } from '../utils/config'

export class FeishuChannel {
  private client: lark.Client
  private config: EggClawConfig
  private onMessage?: (msg: Message) => Promise<void>

  constructor(config: EggClawConfig) {
    this.config = config
    this.client = new lark.Client({
      appId: config.feishu.appId,
      appSecret: config.feishu.appSecret,
      loggerLevel: lark.LoggerLevel.error,
    })
  }

  onReceive(handler: (msg: Message) => Promise<void>): void {
    this.onMessage = handler
  }

  // 发送文本消息
  async sendText(openId: string, text: string): Promise<void> {
    try {
      await this.client.im.message.create({
        params: { receive_id_type: 'open_id' },
        data: {
          receive_id: openId,
          msg_type: 'text',
          content: JSON.stringify({ text }),
        },
      })
      console.log(`[Feishu] Sent to ${openId}: ${text.slice(0, 50)}...`)
    } catch (err) {
      console.error(`[Feishu] Send error: ${err}`)
      throw err
    }
  }

  // 发送富文本消息（支持 Markdown）
  async sendRichText(openId: string, title: string, content: string): Promise<void> {
    const lines = content.split('\n').map(line => [{ tag: 'text', text: line }])
    await this.client.im.message.create({
      params: { receive_id_type: 'open_id' },
      data: {
        receive_id: openId,
        msg_type: 'post',
        content: JSON.stringify({
          zh_cn: { title, content: lines },
        }),
      },
    })
  }

  // 发送卡片消息
  async sendCard(openId: string, card: object): Promise<void> {
    await this.client.im.message.create({
      params: { receive_id_type: 'open_id' },
      data: {
        receive_id: openId,
        msg_type: 'interactive',
        content: JSON.stringify(card),
      },
    })
  }

  // 处理 Webhook 事件（Express 路由使用）
  handleWebhook(body: any): void {
    // 验证 token
    if (body.token && body.token !== this.config.feishu.webhookToken) {
      console.warn('[Feishu] Invalid webhook token')
      return
    }

    // 处理消息事件
    if (body.type === 'event_callback') {
      const event = body.event
      if (event?.type === 'im.message.receive_v1') {
        const msgEvent = event.message
        const msg: Message = {
          id: msgEvent.message_id,
          from: event.sender?.sender_id?.open_id || 'unknown',
          to: 'eggclaw',
          content: this.extractText(msgEvent),
          channel: 'feishu',
          timestamp: Date.now(),
        }
        this.onMessage?.(msg)
      }
    }
  }

  private extractText(message: any): string {
    try {
      if (message.msg_type === 'text') {
        return JSON.parse(message.content).text || ''
      }
      return `[${message.msg_type}]`
    } catch {
      return ''
    }
  }
}
