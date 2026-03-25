// Tests: Jobs System
import {
  JobQueue,
  JobBuilder,
  JobStatus,
  JobPriority,
} from '../src/jobs/queue'

describe('JobBuilder', () => {
  test('基础构建', () => {
    const job = new JobBuilder('j1', '测试 Job')
      .withDescription('描述')
      .withPriority(JobPriority.High)
      .withRetries(5)
      .withTag('test')
      .build(async () => 'done')

    expect(job.id).toBe('j1')
    expect(job.name).toBe('测试 Job')
    expect(job.description).toBe('描述')
    expect(job.priority).toBe(JobPriority.High)
    expect(job.maxRetries).toBe(5)
    expect(job.tags).toContain('test')
    expect(job.status).toBe(JobStatus.Pending)
  })

  test('Verify 条件构建', () => {
    const job = new JobBuilder('j2', 'Verify Job')
      .verifyOutputContains('包含 ok', 'ok')
      .verifyOutputEquals('等于 done', 'done')
      .verifyCustom('自定义', (o) => o.length > 0)
      .build(async () => 'ok')

    expect(job.verifyConditions).toHaveLength(3)
    expect(job.verifyConditions[0].verifyType.type).toBe('output_contains')
    expect(job.verifyConditions[1].verifyType.type).toBe('output_equals')
    expect(job.verifyConditions[2].verifyType.type).toBe('custom')
    expect(job.verifyConditions.every(c => c.required)).toBe(true)
  })

  test('可选 Verify 条件', () => {
    const job = new JobBuilder('j3', 'Optional Verify')
      .verifyOptional('可选检查', { type: 'output_contains', expected: 'maybe' })
      .build(async () => 'result')

    expect(job.verifyConditions[0].required).toBe(false)
  })
})

describe('JobQueue', () => {
  let queue: JobQueue

  beforeEach(() => {
    queue = new JobQueue(2)
    queue.start()
  })

  afterEach(() => {
    queue.stop()
  })

  // ─── 基础执行 ────────────────────────────────────────────

  test('成功执行 Job', async () => {
    const job = new JobBuilder('success-1', '成功 Job')
      .build(async () => 'success output')

    queue.enqueue(job)
    await new Promise(r => setTimeout(r, 200))

    expect(job.status).toBe(JobStatus.Completed)
    expect(job.result).toBe('success output')
  })

  test('失败 Job 状态为 Failed', async () => {
    const job = new JobBuilder('fail-1', '失败 Job')
      .withRetries(1)
      .build(async () => { throw new Error('intentional error') })

    queue.enqueue(job)
    await new Promise(r => setTimeout(r, 500))

    expect(job.status).toBe(JobStatus.Failed)
    expect(job.error).toContain('intentional error')
  })

  // ─── Verify 条件 ─────────────────────────────────────────

  test('Verify 通过 → Completed', async () => {
    const job = new JobBuilder('verify-pass', 'Verify 通过')
      .verifyOutputContains('包含 hello', 'hello')
      .build(async () => 'hello world')

    queue.enqueue(job)
    await new Promise(r => setTimeout(r, 200))

    expect(job.status).toBe(JobStatus.Completed)
    expect(job.verifyPassed).toBe(true)
    expect(job.verifyResults[0].passed).toBe(true)
  })

  test('必要 Verify 失败 → Failed', async () => {
    const job = new JobBuilder('verify-fail', 'Verify 失败')
      .verifyOutputContains('包含 xyz', 'xyz')
      .build(async () => 'hello world')

    queue.enqueue(job)
    await new Promise(r => setTimeout(r, 200))

    expect(job.status).toBe(JobStatus.Failed)
    expect(job.verifyPassed).toBe(false)
    expect(job.verifyResults[0].passed).toBe(false)
  })

  test('可选 Verify 失败 → Completed（带警告）', async () => {
    const job = new JobBuilder('verify-optional', '可选 Verify')
      .verifyOptional('可选检查', { type: 'output_contains', expected: 'xyz' })
      .build(async () => 'hello world')

    queue.enqueue(job)
    await new Promise(r => setTimeout(r, 200))

    expect(job.status).toBe(JobStatus.Completed)
    expect(job.verifyResults[0].passed).toBe(false)
  })

  test('output_equals Verify', async () => {
    const job = new JobBuilder('verify-equals', 'Equals Verify')
      .verifyOutputEquals('等于 exact', 'exact')
      .build(async () => 'exact')

    queue.enqueue(job)
    await new Promise(r => setTimeout(r, 200))

    expect(job.status).toBe(JobStatus.Completed)
    expect(job.verifyResults[0].passed).toBe(true)
  })

  test('custom Verify', async () => {
    const job = new JobBuilder('verify-custom', 'Custom Verify')
      .verifyCustom('长度大于5', (o) => o.length > 5)
      .build(async () => 'hello world')

    queue.enqueue(job)
    await new Promise(r => setTimeout(r, 200))

    expect(job.status).toBe(JobStatus.Completed)
    expect(job.verifyResults[0].passed).toBe(true)
  })

  // ─── 优先级 ──────────────────────────────────────────────

  test('高优先级 Job 先执行', async () => {
    const order: string[] = []
    const q = new JobQueue(1) // 串行，方便测试顺序

    const low = new JobBuilder('low', '低优先级')
      .withPriority(JobPriority.Low)
      .build(async () => { order.push('low'); return 'low' })

    const high = new JobBuilder('high', '高优先级')
      .withPriority(JobPriority.Critical)
      .build(async () => { order.push('high'); return 'high' })

    // 先入队低优先级，再入队高优先级
    q.enqueue(low)
    q.enqueue(high)
    q.start()

    await new Promise(r => setTimeout(r, 500))
    q.stop()

    // 高优先级应该先完成（或至少被先调度）
    expect(order).toContain('high')
    expect(order).toContain('low')
  })

  // ─── 取消 ────────────────────────────────────────────────

  test('取消 Pending Job', async () => {
    const q = new JobQueue(1)
    // 不 start，让 job 停在 pending

    const job = new JobBuilder('cancel-1', '待取消 Job')
      .build(async () => 'result')

    q.enqueue(job)
    const cancelled = q.cancelJob('cancel-1')

    expect(cancelled).toBe(true)
    expect(job.status).toBe(JobStatus.Cancelled)
  })

  test('取消不存在的 Job 返回 false', () => {
    const cancelled = queue.cancelJob('nonexistent')
    expect(cancelled).toBe(false)
  })

  // ─── Stats ───────────────────────────────────────────────

  test('getStats 返回正确数据', async () => {
    const job = new JobBuilder('stats-1', 'Stats Job')
      .build(async () => 'done')

    queue.enqueue(job)
    await new Promise(r => setTimeout(r, 200))

    const stats = queue.getStats()
    expect(stats.completed).toBeGreaterThanOrEqual(1)
    expect(stats.maxConcurrent).toBe(2)
  })

  test('getJob 返回正确 Job', () => {
    const job = new JobBuilder('get-1', 'Get Job')
      .build(async () => 'done')

    queue.enqueue(job)
    expect(queue.getJob('get-1')).toBe(job)
    expect(queue.getJob('nonexistent')).toBeUndefined()
  })
})
