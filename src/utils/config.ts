// EggClaw - Config
import { Message, Response } from './types'
export { Message, Response }

export interface EggClawConfig {
  name: string
  version: string
  anthropic: {
    apiKey: string
    model: string
    maxTokens: number
  }
  feishu: {
    appId: string
    appSecret: string
    enabled: boolean
    webhookToken?: string
  }
  server: {
    port: number
    host: string
  }
  jobs: {
    maxConcurrent: number
    defaultRetries: number
  }
}

export function loadConfig(): EggClawConfig {
  return {
    name: 'EggClaw',
    version: '0.1.0',
    anthropic: {
      apiKey: process.env.ANTHROPIC_API_KEY || '',
      model: process.env.ANTHROPIC_MODEL || 'claude-3-5-sonnet-20241022',
      maxTokens: 4096,
    },
    feishu: {
      appId: process.env.FEISHU_APP_ID || '',
      appSecret: process.env.FEISHU_APP_SECRET || '',
      enabled: process.env.FEISHU_ENABLED === 'true',
      webhookToken: process.env.FEISHU_WEBHOOK_TOKEN,
    },
    server: {
      port: parseInt(process.env.PORT || '3000'),
      host: process.env.HOST || 'localhost',
    },
    jobs: {
      maxConcurrent: parseInt(process.env.JOBS_MAX_CONCURRENT || '4'),
      defaultRetries: parseInt(process.env.JOBS_DEFAULT_RETRIES || '3'),
    },
  }
}
