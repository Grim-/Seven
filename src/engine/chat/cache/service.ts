import type { CachePhase, CacheSaveJob, CacheSaveReason } from '@shared/types'
import type { Events } from '@shared/protocol'
import { ContextCacheStore } from '../cacheStore'
import { CacheSaveQueue, type SaveRun } from './queue'

type Emit = <K extends keyof Events>(event: K, payload: Events[K]) => void

/**
 * One owner for a chat's context cache: which chat holds the model's slot and how many tokens are in it,
 * what each chat's cache is doing right now, and the caches kept on disk. The runner asks this; it keeps
 * no cache state of its own, so there is one place to read and one place to change.
 */
export class ContextCache {
  readonly store: ContextCacheStore
  readonly saves: CacheSaveQueue
  private liveSession: string | null = null
  private liveTokenCount: number | null = null
  private phases = new Map<string, CachePhase>()

  constructor(
    private emit: Emit,
    private sessionTitleOf: (sessionId: string) => string,
    runSave: SaveRun
  ) {
    this.store = new ContextCacheStore(sessionTitleOf)
    this.saves = new CacheSaveQueue(runSave, (job) => this.emit('cache.state', { sessionId: job.sessionId, phase: this.phase(job.sessionId), save: job }))
  }

  /** Queues this chat's cache to be written to disk. The caller decides what, if anything, waits for it. */
  queueSave(sessionId: string, modelId: string, reason: CacheSaveReason): CacheSaveJob {
    return this.saves.add(sessionId, this.sessionTitleOf(sessionId) || 'Chat', modelId, reason)
  }

  /** The chat whose prompt is in the model's slot, if any. */
  get liveSessionId(): string | null {
    return this.liveSession
  }

  /** Tokens held in the slot for that chat, as the server last reported them. */
  get liveTokens(): number | null {
    return this.liveTokenCount
  }

  isLive(sessionId: string): boolean {
    return this.liveSession === sessionId
  }

  /** This chat now holds the slot. */
  setLive(sessionId: string, tokens: number | null = null): void {
    if (this.liveSession !== sessionId) this.liveTokenCount = null
    this.liveSession = sessionId
    if (tokens !== null) this.liveTokenCount = tokens
  }

  setTokens(tokens: number | null): void {
    if (tokens !== null) this.liveTokenCount = tokens
  }

  /** Nothing of this chat is in the slot any more. */
  clearLive(): void {
    this.liveSession = null
    this.liveTokenCount = null
  }

  tokensFor(sessionId: string): number | null {
    return this.isLive(sessionId) ? this.liveTokenCount : null
  }

  phase(sessionId: string): CachePhase {
    return this.phases.get(sessionId) ?? 'idle'
  }

  setPhase(sessionId: string, phase: CachePhase): void {
    if (phase === 'idle') this.phases.delete(sessionId)
    else this.phases.set(sessionId, phase)
    this.emit('cache.state', { sessionId, phase, save: this.saves.jobFor(sessionId) })
  }

  /**
   * The chat's prompt was cut back to an earlier boundary (a rewind, a reply written again, a version
   * flipped). The slot still holds the prefix the next turn reuses, but how much of it is anyone's guess
   * until the server reports again, so the count is dropped rather than left wrong.
   */
  cut(sessionId: string): void {
    if (this.isLive(sessionId)) this.liveTokenCount = null
    this.changed(sessionId)
  }

  /** The caches on disk changed, with no news about what a chat is doing. */
  changed(sessionId: string | null): void {
    this.emit('cache.state', { sessionId, phase: null, save: sessionId ? this.saves.jobFor(sessionId) : null })
  }
}
