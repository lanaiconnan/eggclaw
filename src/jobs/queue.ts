// EggClaw - Jobs System
// 来自 XiaoClaw 的设计，TypeScript 实现

export enum JobStatus {
  Pending = 'pending',
  Running = 'running',
  Completed = 'completed',
  Failed = 'failed',
  Cancelled = 'cancelled',
  Retrying = 'retrying',
}

export enum JobPriority {
  Low = 1,
  Normal = 2,
  High = 3,
  Critical = 4,
}

// ✅ GSD 风格 Verify 条件
export type JobVerifyType =
  | { type: 'output_contains'; expected: string }
  | { type: 'output_equals'; expected: string }
  | { type: 'custom'; checker: (output: string) => boolean }
  | { type: 'no_verify' }

export interface JobVerifyCondition {
  description: string
  verifyType: JobVerifyType
  required: boolean  // false = 只警告，不失败
}

export interface JobVerifyResult {
  condition: JobVerifyCondition
  passed: boolean
  actualOutput?: string
  error?: string
}

export interface Job {
  id: string
  name: string
  description: string
  status: JobStatus
  priority: JobPriority
  handler: () => Promise<string>
  maxRetries: number
  retryCount: number
  verifyConditions: JobVerifyCondition[]
  verifyResults: JobVerifyResult[]
  verifyPassed?: boolean
  createdAt: number
  startedAt?: number
  completedAt?: number
  result?: string
  error?: string
  tags: string[]
}

export interface JobResult {
  jobId: string
  status: JobStatus
  result?: string
  error?: string
  durationMs: number
  retryCount: number
  verifyResults: JobVerifyResult[]
  verifyPassed?: boolean
}

// ============ JobBuilder ============

export class JobBuilder {
  private job: Partial<Job> & { verifyConditions: JobVerifyCondition[]; tags: string[] }

  constructor(id: string, name: string) {
    this.job = {
      id,
      name,
      description: '',
      priority: JobPriority.Normal,
      maxRetries: 3,
      retryCount: 0,
      verifyConditions: [],
      verifyResults: [],
      tags: [],
      status: JobStatus.Pending,
      createdAt: Date.now(),
    }
  }

  withDescription(desc: string): this {
    this.job.description = desc
    return this
  }

  withPriority(priority: JobPriority): this {
    this.job.priority = priority
    return this
  }

  withRetries(retries: number): this {
    this.job.maxRetries = retries
    return this
  }

  withTag(tag: string): this {
    this.job.tags.push(tag)
    return this
  }

  // ✅ Verify 条件
  verifyOutputContains(desc: string, expected: string): this {
    this.job.verifyConditions.push({
      description: desc,
      verifyType: { type: 'output_contains', expected },
      required: true,
    })
    return this
  }

  verifyOutputEquals(desc: string, expected: string): this {
    this.job.verifyConditions.push({
      description: desc,
      verifyType: { type: 'output_equals', expected },
      required: true,
    })
    return this
  }

  verifyCustom(desc: string, checker: (output: string) => boolean): this {
    this.job.verifyConditions.push({
      description: desc,
      verifyType: { type: 'custom', checker },
      required: true,
    })
    return this
  }

  verifyOptional(desc: string, verifyType: JobVerifyType): this {
    this.job.verifyConditions.push({
      description: desc,
      verifyType,
      required: false,
    })
    return this
  }

  build(handler: () => Promise<string>): Job {
    return {
      ...this.job,
      handler,
      status: JobStatus.Pending,
      retryCount: 0,
      verifyResults: [],
      createdAt: Date.now(),
    } as Job
  }
}

// ============ JobQueue ============

export class JobQueue {
  private jobs: Job[] = []
  private running = false
  private currentRunning = 0
  private readonly maxConcurrent: number

  constructor(maxConcurrent = 4) {
    this.maxConcurrent = maxConcurrent
  }

  enqueue(job: Job): void {
    this.jobs.push(job)
    console.log(`[Jobs] Enqueued: ${job.name} (${JobPriority[job.priority]})`)
    if (this.running) this.processNext()
  }

  start(): void {
    this.running = true
    console.log('[Jobs] Queue started')
    this.processNext()
  }

  stop(): void {
    this.running = false
    console.log('[Jobs] Queue stopped')
  }

  private processNext(): void {
    while (this.currentRunning < this.maxConcurrent && this.jobs.length > 0) {
      this.sortByPriority()
      const job = this.jobs.find(j => j.status === JobStatus.Pending)
      if (!job) break
      job.status = JobStatus.Running
      this.executeJob(job)
    }
  }

  private async executeJob(job: Job): Promise<void> {
    this.currentRunning++
    const startTime = Date.now()
    job.startedAt = startTime

    console.log(`[Jobs] Starting: ${job.name}`)

    try {
      const output = await this.runWithRetry(job)
      job.result = output

      // ✅ 执行 Verify 条件
      if (job.verifyConditions.length > 0) {
        const verifyPassed = this.runVerify(job, output)
        job.verifyPassed = verifyPassed

        const requiredFailed = job.verifyResults.filter(r => !r.passed && r.condition.required)
        if (requiredFailed.length > 0) {
          job.status = JobStatus.Failed
          job.error = `Verify failed: ${requiredFailed.map(r => r.condition.description).join(', ')}`
          console.error(`[Jobs] ❌ Failed (verify): ${job.name}`)
        } else {
          job.status = JobStatus.Completed
          const optFailed = job.verifyResults.filter(r => !r.passed && !r.condition.required)
          if (optFailed.length > 0) {
            console.warn(`[Jobs] ⚠️  Completed (optional verify failed): ${job.name}`)
          } else {
            console.log(`[Jobs] ✅ Completed: ${job.name} (${Date.now() - startTime}ms)`)
          }
        }
      } else {
        job.status = JobStatus.Completed
        job.verifyPassed = true
        console.log(`[Jobs] ✅ Completed: ${job.name} (${Date.now() - startTime}ms)`)
      }
    } catch (err) {
      job.status = JobStatus.Failed
      job.error = err instanceof Error ? err.message : String(err)
      job.verifyPassed = false
      console.error(`[Jobs] ❌ Failed: ${job.name} — ${job.error}`)
    }

    job.completedAt = Date.now()
    this.currentRunning--
    this.processNext()
  }

  private async runWithRetry(job: Job): Promise<string> {
    let attempts = 0
    while (true) {
      attempts++
      try {
        return await job.handler()
      } catch (err) {
        if (attempts >= job.maxRetries) throw err
        job.retryCount = attempts
        job.status = JobStatus.Retrying
        const delay = 100 * Math.pow(2, attempts - 1)
        console.warn(`[Jobs] Retry ${attempts}/${job.maxRetries}: ${job.name} (wait ${delay}ms)`)
        await new Promise(r => setTimeout(r, delay))
        job.status = JobStatus.Running
      }
    }
  }

  private runVerify(job: Job, output: string): boolean {
    let allRequiredPassed = true

    for (const condition of job.verifyConditions) {
      const result = this.runSingleVerify(condition, output)
      job.verifyResults.push(result)

      if (!result.passed) {
        if (condition.required) {
          allRequiredPassed = false
          console.error(`  ❌ FAIL [${condition.description}]: ${result.error}`)
        } else {
          console.warn(`  ⚠️  WARN [${condition.description}]: ${result.error}`)
        }
      } else {
        console.log(`  ✅ PASS [${condition.description}]`)
      }
    }

    return allRequiredPassed
  }

  private runSingleVerify(condition: JobVerifyCondition, output: string): JobVerifyResult {
    const vt = condition.verifyType

    if (vt.type === 'output_contains') {
      const passed = output.includes(vt.expected)
      return {
        condition,
        passed,
        actualOutput: output,
        error: passed ? undefined : `Expected output to contain: "${vt.expected}"`,
      }
    }

    if (vt.type === 'output_equals') {
      const passed = output.trim() === vt.expected.trim()
      return {
        condition,
        passed,
        actualOutput: output,
        error: passed ? undefined : `Expected: "${vt.expected}", got: "${output.trim()}"`,
      }
    }

    if (vt.type === 'custom') {
      const passed = vt.checker(output)
      return {
        condition,
        passed,
        actualOutput: output,
        error: passed ? undefined : 'Custom verify condition failed',
      }
    }

    return { condition, passed: true }
  }

  private sortByPriority(): void {
    this.jobs.sort((a, b) => b.priority - a.priority)
  }

  getStats() {
    return {
      total: this.jobs.length,
      pending: this.jobs.filter(j => j.status === JobStatus.Pending).length,
      running: this.jobs.filter(j => j.status === JobStatus.Running).length,
      completed: this.jobs.filter(j => j.status === JobStatus.Completed).length,
      failed: this.jobs.filter(j => j.status === JobStatus.Failed).length,
      maxConcurrent: this.maxConcurrent,
      currentRunning: this.currentRunning,
    }
  }

  getJob(id: string): Job | undefined {
    return this.jobs.find(j => j.id === id)
  }

  cancelJob(id: string): boolean {
    const job = this.jobs.find(j => j.id === id && j.status === JobStatus.Pending)
    if (job) {
      job.status = JobStatus.Cancelled
      console.log(`[Jobs] Cancelled: ${job.name}`)
      return true
    }
    return false
  }
}
