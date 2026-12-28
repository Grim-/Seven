import type { CacheSaveJob, CacheSaveReason } from '@shared/types'

/** Writes one queued save. `update` reports what the job is doing; the queue decides what that means. */
export type SaveRun = (job: CacheSaveJob, update: (patch: Partial<CacheSaveJob>) => void) => Promise<void>

/**
 * Saves of chat caches to disk, one at a time.
 *
 * A llama-server slot save writes the whole slot in one task and cannot be stopped or split, so the only
 * thing Seven can decide is *when* it runs and what waits for it. Only the `server-writing` part holds the
 * slot; everything after it is file work that can run beside the next reply. So a chat that is left queues
 * its save, the next turn waits for the slot part alone, and switching chats stops feeling like a reload.
 *
 * A newer save for the same chat replaces one still waiting: the older state would be thrown away anyway.
 */
export class CacheSaveQueue {
  private waiting: CacheSaveJob[] = []
  private running: CacheSaveJob | null = null
  private chain: Promise<void> = Promise.resolve()
  private slotBusy: Promise<void> | null = null
  private freeSlot: (() => void) | null = null

  constructor(
    private run: SaveRun,
    private onChange: (job: CacheSaveJob) => void
  ) {}

  /** The job this chat has queued or running, if any. */
  jobFor(sessionId: string): CacheSaveJob | null {
    if (this.running?.sessionId === sessionId) return this.running
    return this.waiting.find((j) => j.sessionId === sessionId) ?? null
  }

  list(): CacheSaveJob[] {
    return [...(this.running ? [this.running] : []), ...this.waiting]
  }

  get busy(): boolean {
    return this.running !== null || this.waiting.length > 0
  }

  add(sessionId: string, sessionTitle: string, modelId: string, reason: CacheSaveReason): CacheSaveJob {
    const job: CacheSaveJob = {
      sessionId,
      sessionTitle,
      modelId,
      reason,
      phase: 'waiting',
      queuedAt: Date.now(),
      bytesWritten: 0,
      bytesExpected: null
    }
    this.waiting = [...this.waiting.filter((j) => j.sessionId !== sessionId), job]
    this.onChange(job)
    this.kick()
    return job
  }

  /**
   * Drops a save that has not started. One already writing cannot be stopped — llama-server has no cancel —
   * so it is marked instead: it finishes, and whoever runs it throws its file away.
   */
  cancel(sessionId: string): boolean {
    const queued = this.waiting.find((j) => j.sessionId === sessionId)
    if (queued) {
      this.waiting = this.waiting.filter((j) => j !== queued)
      this.fail(queued, 'Cancelled before it started.')
      return true
    }
    if (this.running?.sessionId === sessionId && !this.running.cancelled) {
      this.running.cancelled = true
      this.onChange(this.running)
      return true
    }
    return false
  }

  /** Queued saves for another model can never be written: the slot holds something else now. */
  dropOtherModels(modelId: string | null): CacheSaveJob[] {
    const dropped = this.waiting.filter((j) => j.modelId !== modelId)
    if (!dropped.length) return []
    this.waiting = this.waiting.filter((j) => j.modelId === modelId)
    for (const job of dropped) this.fail(job, 'The model changed before this save started.')
    return dropped
  }

  /**
   * Resolves once nothing is writing to the model's slot. The file work of a save may still be going; that
   * does not stop a reply.
   */
  async slotFree(): Promise<void> {
    while (this.slotBusy) await this.slotBusy
  }

  /** Waits for this chat's queued save to reach the point where the slot is free again. */
  async slotFreeFor(sessionId: string): Promise<void> {
    while (this.jobFor(sessionId)) {
      if (this.running?.sessionId === sessionId && !this.slotBusy) return
      if (!this.running) this.kick()
      await (this.slotBusy ?? this.chain)
    }
  }

  /** Waits until this chat's save, if it has one, is stored. */
  async finishFor(sessionId: string): Promise<void> {
    while (this.jobFor(sessionId)) {
      this.kick()
      await this.chain
    }
  }

  /** Runs everything still queued and waits for it. For an unload, where nothing may be left unwritten. */
  async finishAll(): Promise<void> {
    while (this.running || this.waiting.length) {
      this.kick()
      await this.chain
    }
  }

  private fail(job: CacheSaveJob, error: string): void {
    job.phase = 'failed'
    job.error = error
    this.onChange(job)
  }

  private kick(): void {
    this.chain = this.chain.then(() => this.next())
  }

  private async next(): Promise<void> {
    if (this.running) return
    const job = this.waiting.shift()
    if (!job) return
    this.running = job
    let release = (): void => {}
    this.slotBusy = new Promise<void>((resolve) => {
      release = resolve
    })
    const freeSlot = (): void => {
      if (this.freeSlot !== release) return
      this.freeSlot = null
      this.slotBusy = null
      release()
    }
    this.freeSlot = release
    job.phase = 'server-writing'
    this.onChange(job)
    try {
      await this.run(job, (patch) => {
        Object.assign(job, patch)
        if (patch.phase && patch.phase !== 'server-writing' && patch.phase !== 'waiting') freeSlot()
        this.onChange(job)
      })
      if (job.cancelled) this.fail(job, 'Cancelled; what it had written was thrown away.')
      else {
        job.phase = 'done'
        this.onChange(job)
      }
    } catch (err) {
      this.fail(job, err instanceof Error ? err.message : String(err))
    } finally {
      freeSlot()
      this.running = null
      if (this.waiting.length) this.kick()
    }
  }
}
