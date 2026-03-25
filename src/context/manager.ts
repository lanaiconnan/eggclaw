// EggClaw - Context Manager (GSD P0)
// 防止 Context Rot

export enum ContextEntryType {
  UserMessage = 'user',
  AssistantMessage = 'assistant',
  SystemEvent = 'system',
  TaskResult = 'task_result',
  StateSnapshot = 'snapshot',
}

export interface ContextEntry {
  id: string
  type: ContextEntryType
  content: string
  tokenEstimate: number
  timestamp: number
  importance: number  // 1-10
  pinned: boolean
}

export interface ContextStats {
  totalEntries: number
  totalTokens: number
  maxTokens: number
  usagePercent: number
  compressionCount: number
  pinnedCount: number
}

export class ContextManager {
  private entries: ContextEntry[] = []
  private totalTokens = 0
  private compressionCount = 0
  private readonly maxTokens: number
  private readonly compressionThreshold: number
  readonly sessionId: string

  constructor(sessionId: string, maxTokens = 100000, compressionThreshold = 0.75) {
    this.sessionId = sessionId
    this.maxTokens = maxTokens
    this.compressionThreshold = compressionThreshold
  }

  add(type: ContextEntryType, content: string, importance: number): void {
    const tokens = this.estimateTokens(content)
    const entry: ContextEntry = {
      id: `ctx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      type,
      content,
      tokenEstimate: tokens,
      timestamp: Date.now(),
      importance,
      pinned: false,
    }

    this.entries.push(entry)
    this.totalTokens += tokens

    if (this.totalTokens / this.maxTokens >= this.compressionThreshold) {
      this.compress()
    }
  }

  addUserMessage(content: string): void { this.add(ContextEntryType.UserMessage, content, 7) }
  addAssistantMessage(content: string): void { this.add(ContextEntryType.AssistantMessage, content, 6) }
  addTaskResult(content: string): void { this.add(ContextEntryType.TaskResult, content, 9) }
  addSystemEvent(content: string): void { this.add(ContextEntryType.SystemEvent, content, 8) }

  pin(id: string): void {
    const entry = this.entries.find(e => e.id === id)
    if (entry) entry.pinned = true
  }

  private compress(): void {
    const target = Math.floor(this.maxTokens * 0.5)
    console.log(`[Context] Compressing... (${this.usagePercent()}% → target 50%)`)

    // Hybrid 策略：pinned > 高重要性 > 最近
    const pinned = this.entries.filter(e => e.pinned)
    const high = this.entries.filter(e => !e.pinned && e.importance >= 8)
      .sort((a, b) => b.timestamp - a.timestamp)
    const normal = this.entries.filter(e => !e.pinned && e.importance < 8)
      .sort((a, b) => b.timestamp - a.timestamp)

    const kept: ContextEntry[] = []
    let keptTokens = 0

    for (const entry of [...pinned, ...high, ...normal]) {
      if (keptTokens + entry.tokenEstimate <= target) {
        kept.push(entry)
        keptTokens += entry.tokenEstimate
      }
    }

    const droppedCount = this.entries.length - kept.length
    if (droppedCount > 0) {
      const summary: ContextEntry = {
        id: `ctx-summary-${Date.now()}`,
        type: ContextEntryType.StateSnapshot,
        content: `[Context compressed: ${droppedCount} entries removed at ${new Date().toISOString()}]`,
        tokenEstimate: 20,
        timestamp: Date.now(),
        importance: 10,
        pinned: true,
      }
      kept.push(summary)
      keptTokens += summary.tokenEstimate
    }

    // 🔴 Fix #2: 压缩后按时间排序，保证对话历史顺序正确
    this.entries = kept.sort((a, b) => a.timestamp - b.timestamp)
    this.totalTokens = keptTokens
    this.compressionCount++

    console.log(`[Context] Compressed. Now at ${this.usagePercent()}%`)
  }

  usagePercent(): number {
    return Math.round((this.totalTokens / this.maxTokens) * 100)
  }

  getStats(): ContextStats {
    return {
      totalEntries: this.entries.length,
      totalTokens: this.totalTokens,
      maxTokens: this.maxTokens,
      usagePercent: this.usagePercent(),
      compressionCount: this.compressionCount,
      pinnedCount: this.entries.filter(e => e.pinned).length,
    }
  }

  getSnapshot(): string {
    const important = this.entries.filter(e => e.pinned || e.importance >= 8)
    return important.map(e => `[${e.type}] ${e.content}`).join('\n')
  }

  getRecentMessages(n = 20): Array<{ role: 'user' | 'assistant'; content: string }> {
    return this.entries
      .filter(e =>
        e.type === ContextEntryType.UserMessage ||
        e.type === ContextEntryType.AssistantMessage
      )
      .slice(-n)
      .map(e => ({
        role: e.type === ContextEntryType.UserMessage ? 'user' : 'assistant',
        content: e.content,
      }))
  }

  healthBar(): string {
    const pct = this.usagePercent()
    const filled = Math.floor(pct / 5)
    const empty = 20 - filled
    const bar = '█'.repeat(filled) + '░'.repeat(empty)
    const status = pct < 50 ? '🟢' : pct < 75 ? '🟡' : '🔴'
    return `[${bar}] ${pct}% ${status}`
  }

  private estimateTokens(text: string): number {
    return Math.ceil(text.length / 4) + 1
  }
}
