// Tests: Config
import { loadConfig } from '../src/utils/config'

describe('loadConfig', () => {
  const originalEnv = process.env

  beforeEach(() => {
    process.env = { ...originalEnv }
  })

  afterEach(() => {
    process.env = originalEnv
  })

  test('默认值正确', () => {
    delete process.env.ANTHROPIC_API_KEY
    delete process.env.PORT
    delete process.env.FEISHU_ENABLED

    const config = loadConfig()

    expect(config.name).toBe('EggClaw')
    expect(config.version).toBe('0.1.0')
    expect(config.anthropic.model).toBe('claude-3-5-sonnet-20241022')
    expect(config.anthropic.maxTokens).toBe(4096)
    expect(config.server.port).toBe(3000)
    expect(config.server.host).toBe('localhost')
    expect(config.feishu.enabled).toBe(false)
    expect(config.jobs.maxConcurrent).toBe(4)
  })

  test('环境变量覆盖默认值', () => {
    process.env.ANTHROPIC_API_KEY = 'test-key'
    process.env.PORT = '8080'
    process.env.FEISHU_ENABLED = 'true'
    process.env.JOBS_MAX_CONCURRENT = '8'

    const config = loadConfig()

    expect(config.anthropic.apiKey).toBe('test-key')
    expect(config.server.port).toBe(8080)
    expect(config.feishu.enabled).toBe(true)
    expect(config.jobs.maxConcurrent).toBe(8)
  })

  test('FEISHU_ENABLED 只有 "true" 才为 true', () => {
    process.env.FEISHU_ENABLED = 'false'
    expect(loadConfig().feishu.enabled).toBe(false)

    process.env.FEISHU_ENABLED = '1'
    expect(loadConfig().feishu.enabled).toBe(false)

    process.env.FEISHU_ENABLED = 'true'
    expect(loadConfig().feishu.enabled).toBe(true)
  })
})
