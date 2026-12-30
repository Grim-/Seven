import type { Point } from '@shared/shapes'
import { frameDraws } from '../../../game/map/FrameDraws'

/** Any pointer-like event that may carry coalesced hardware samples. */
export interface CoalescedPointerSource {
  clientX: number
  clientY: number
  nativeEvent?: { getCoalescedEvents?: () => readonly { clientX: number; clientY: number }[] }
  getCoalescedEvents?: () => readonly { clientX: number; clientY: number }[]
}

/** Extracts all coalesced pointer samples in chronological order, falling back to the single event itself. */
export function coalescedEventsOf(e: CoalescedPointerSource): readonly { clientX: number; clientY: number }[] {
  const list = e.nativeEvent?.getCoalescedEvents?.() ?? e.getCoalescedEvents?.()
  return list && list.length > 0 ? list : [e]
}

/**
 * Steps evenly along a 2D segment `(from → to)` every `stepPx` pixels (always ending at `to` when moved).
 * Used by scatter and cell brushes so fast pointer sweeps never leave gaps between samples.
 */
export function stepPointsAlong(from: Point, to: Point, stepPx: number): Point[] {
  const dx = to.x - from.x
  const dy = to.y - from.y
  const dist = Math.hypot(dx, dy)
  const step = Math.max(1, stepPx)
  if (dist <= step) return [to]
  const count = Math.ceil(dist / step)
  const out: Point[] = []
  for (let i = 1; i <= count; i++) {
    const t = i / count
    out.push({ x: Math.round(from.x + dx * t), y: Math.round(from.y + dy * t) })
  }
  return out
}

/**
 * Imperative per-stroke pipeline for `ToolSurface` tools:
 * - Coalesces rapid `pointermove` frames to at most one `requestAnimationFrame` flush.
 * - Serializes async chunk-pinning work (`enqueue`) in strict stroke order so crossing 128×128 chunk seams never races.
 * - Guards `finish()` and `abort()` by stroke generation so cancelled strokes roll back cleanly without leaking late writes.
 * - Holds off drawing pictures of chunks out of view (`frameDraws`) while the stroke is under way.
 * A tool's layer has its own from `useStrokeSession()`.
 */
export class StrokeSession {
  private activeFlag = false
  private generation = 0
  private rafId: number | null = null
  private chain: Promise<void> = Promise.resolve()
  private scheduleRaf: (cb: () => void) => number
  private cancelRaf: (id: number) => void

  constructor(timers?: { requestFrame: (cb: () => void) => number; cancelFrame: (id: number) => void }) {
    this.scheduleRaf = timers?.requestFrame ?? ((cb) => window.requestAnimationFrame(cb))
    this.cancelRaf = timers?.cancelFrame ?? ((id) => window.cancelAnimationFrame(id))
  }

  get active(): boolean {
    return this.activeFlag
  }

  /** Starts a new stroke generation, invalidating any unfinished prior stroke. */
  begin(): number {
    this.clearRaf()
    this.activeFlag = true
    frameDraws.pauseBackground(this)
    return ++this.generation
  }

  /** Schedules `flush` once on the next animation frame while this stroke remains active. */
  schedule(flush: () => void | Promise<void>): void {
    if (!this.activeFlag || this.rafId !== null) return
    const gen = this.generation
    this.rafId = this.scheduleRaf(() => {
      this.rafId = null
      if (!this.activeFlag || this.generation !== gen) return
      this.enqueueFor(gen, flush)
    })
  }

  /** Appends synchronous or async chunk-holding work to this stroke's ordered execution queue. */
  enqueue(work: () => void | Promise<void>): void {
    if (!this.activeFlag) return
    this.enqueueFor(this.generation, work)
  }

  private enqueueFor(gen: number, work: () => void | Promise<void>): void {
    this.chain = this.chain.then(async () => {
      if (this.generation !== gen) return
      await work()
    })
  }

  /** Flushes `finalBatch` immediately and runs `onCommit` once all queued async work for this stroke drains. */
  finish(finalBatch?: () => void | Promise<void>, onCommit?: () => void | Promise<void>): Promise<void> {
    if (!this.activeFlag) return Promise.resolve()
    this.clearRaf()
    const gen = this.generation
    this.activeFlag = false
    this.release()
    if (finalBatch) this.enqueueFor(gen, finalBatch)
    if (onCommit) this.enqueueFor(gen, onCommit)
    return this.chain
  }

  /** Cancels the active stroke immediately, invalidating queued batches and running `onAbort` once in-flight work settles. */
  abort(onAbort?: () => void | Promise<void>): Promise<void> {
    if (!this.activeFlag) return Promise.resolve()
    this.clearRaf()
    this.activeFlag = false
    this.release()
    this.generation++
    if (onAbort) {
      this.chain = this.chain.then(async () => {
        await onAbort()
      })
    }
    return this.chain
  }

  /** Lets pictures of chunks out of view be drawn again; for a stroke whose tool went away too. */
  release(): void {
    frameDraws.resumeBackground(this)
  }

  private clearRaf(): void {
    if (this.rafId !== null) {
      this.cancelRaf(this.rafId)
      this.rafId = null
    }
  }
}
