// Tests: Context Manager
import { ContextManager, ContextEntryType } from '../src/context/manager'

describe('ContextManager', () => {
  let ctx: ContextManager

  beforeEach(() => {
    ctx = new ContextManager('test-session', 1000, 0.75)
  })

  // ─── 基础功能 ───────────────────────────────────────────

  test('初始状态为空', () => {
    const stats = ctx.getStats()
    expect(stats.totalEntries).toBe(0)
    expect(stats.totalTokens).toBe(0)
    expect(stats.usagePercent).toBe(0)
  })

  test('添加用户消息', () => {
    ctx.addUserMessage('你好')
    const stats = ctx.getStats()
    expect(stats.totalEntries).toBe(1)
    expect(stats.totalTokens).toBeGreaterThan(0)
  })

  test('添加多种类型消息', () => {
    ctx.addUserMessage('用户消息')
    ctx.addAssistantMessage('助手回复')
    ctx.addSystemEvent('系统事件')
    ctx.addTaskResult('任务结果')
    expect(ctx.getStats().totalEntries).toBe(4)
  })

  // ─── getRecentMessages ──────────────────────────────────

  test('getRecentMessages 只返回对话消息', () => {
    ctx.addUserMessage('问题1')
    ctx.addAssistantMessage('回答1')
    ctx.addSystemEvent('系统事件（不应出现）')
    ctx.addUserMessage('问题2')

    const msgs = ctx.getRecentMessages(10)
    expect(msgs).toHaveLength(3)
    expect(msgs[0].role).toBe('user')
    expect(msgs[1].role).toBe('assistant')
    expect(msgs[2].role).toBe('user')
  })

  test('getRecentMessages 限制数量', () => {
    for (let i = 0; i < 10; i++) {
      ctx.addUserMessage(`消息 ${i}`)
    }
    const msgs = ctx.getRecentMessages(3)
    expect(msgs).toHaveLength(3)
    // 应该是最后 3 条
    expect(msgs[2].content).toBe('消息 9')
  })

  // ─── Pin ────────────────────────────────────────────────

  test('pin 功能', () => {
    ctx.addUserMessage('重要消息')
    const stats = ctx.getStats()
    expect(stats.pinnedCount).toBe(0)

    // 获取第一条 entry 的 id（通过 getSnapshot 间接验证）
    // 直接测试 pin 后 pinnedCount 变化
    const entries = (ctx as any).entries as Array<{ id: string; pinned: boolean }>
    ctx.pin(entries[0].id)
    expect(ctx.getStats().pinnedCount).toBe(1)
  })

  // ─── 压缩 ───────────────────────────────────────────────

  test('压缩后 token 数量减少', () => {
    // 填满到 75% 以上触发压缩
    const longText = 'A'.repeat(300) // ~75 tokens
    for (let i = 0; i < 12; i++) {
      ctx.addUserMessage(longText)
    }
    const stats = ctx.getStats()
    // 压缩后应该低于 75%
    expect(stats.usagePercent).toBeLessThan(75)
    expect(stats.compressionCount).toBeGreaterThan(0)
  })

  test('压缩后消息顺序保持正确', () => {
    const longText = 'B'.repeat(300)
    ctx.addUserMessage('第一条消息')
    for (let i = 0; i < 10; i++) {
      ctx.addUserMessage(longText)
    }
    ctx.addUserMessage('最后一条消息')

    const msgs = ctx.getRecentMessages(50)
    // 最后一条应该在末尾
    expect(msgs[msgs.length - 1].content).toBe('最后一条消息')
  })

  test('压缩后 compressionCount 递增', () => {
    const longText = 'C'.repeat(300)
    for (let i = 0; i < 12; i++) {
      ctx.addUserMessage(longText)
    }
    expect(ctx.getStats().compressionCount).toBeGreaterThanOrEqual(1)
  })

  // ─── healthBar ──────────────────────────────────────────

  test('healthBar 格式正确', () => {
    const bar = ctx.healthBar()
    expect(bar).toMatch(/\[█*░*\] \d+% (🟢|🟡|🔴)/)
  })

  test('healthBar 0% 显示绿色', () => {
    expect(ctx.healthBar()).toContain('🟢')
  })
})
