import { errorReport } from '../problems'
import type { WorkHandle, WorkItem, WorkSpec } from './types'

/** How long finished work stays listed, so surfaces can say it ended (ms); work that `workStays` is listed until dismissed. */
export const WORK_KEPT_MS = 8000

/** Work is shown once it has run this long, so work that ends in a moment never flickers (ms). */
export const WORK_SHOWN_AFTER_MS = 400

/** Whether ended work stays listed until it is dismissed: anything that failed, and a finished big job (`WorkSpec.kept`) that took long enough to be shown. */
export const workStays = (item: WorkItem): boolean =>
  item.state === 'failed' || (item.state === 'done' && item.kept && (item.ended ?? item.started) - item.started >= WORK_SHOWN_AFTER_MS)

/** What a tracker is told from outside: failures to route to Problems, and the time and timers (tests give their own). */
export interface WorkTrackerHost {
  /** Starts every id, so work from two trackers (the engine's, the window's) never shares one. */
  prefix: string
  failed(item: WorkItem, err: unknown): void
  now?(): number
  /** Runs `run` after `ms` (to let finished work go); a timer when left out. */
  later?(run: () => void, ms: number): void
}

/**
 * The one place work is reported, in the engine or in the window: work starts with what it is (`start`, or `run`
 * to end or fail it with the function it runs), steps as it goes and ends, fails or is cancelled. Listeners hear every
 * change; finished work stays listed for `WORK_KEPT_MS`, then goes, but work that `workStays` is listed until it is
 * dismissed or the same work starts again.
 */
export class WorkTracker {
  private readonly items = new Map<string, WorkItem>()
  private readonly cancels = new Map<string, AbortController & { stop?: () => void }>()
  private readonly listeners = new Set<(items: readonly WorkItem[]) => void>()
  private count = 0

  constructor(private readonly host: WorkTrackerHost) {}

  private now(): number {
    return this.host.now?.() ?? Date.now()
  }

  /** Every piece of work listed now, oldest first. */
  list(): WorkItem[] {
    this.prune()
    return [...this.items.values()]
  }

  /** Hears every change, with the list as it stands; returns how to stop. */
  listen(heard: (items: readonly WorkItem[]) => void): () => void {
    this.listeners.add(heard)
    return () => this.listeners.delete(heard)
  }

  start(spec: WorkSpec): WorkHandle {
    const id = `${this.host.prefix}${++this.count}`
    const control = new AbortController()
    this.replace(spec)
    this.cancels.set(id, Object.assign(control, { stop: spec.cancel }))
    this.items.set(id, {
      id,
      label: spec.label,
      area: spec.area,
      unit: spec.unit ?? null,
      subject: spec.subject ?? null,
      made: spec.made ?? null,
      kept: Boolean(spec.kept),
      blocking: Boolean(spec.blocking),
      immediate: Boolean(spec.immediate),
      done: 0,
      startedDone: 0,
      total: spec.total ?? null,
      phase: null,
      cancellable: Boolean(spec.cancellable || spec.cancel),
      state: 'running',
      started: this.now(),
      ended: null,
      error: null
    })
    this.changed()
    const running = () => this.items.get(id)?.state === 'running'
    const change = (patch: Partial<WorkItem>) => {
      const item = this.items.get(id)
      if (!item || item.state !== 'running') return
      this.items.set(id, { ...item, ...patch })
      this.changed()
    }
    return {
      id,
      signal: control.signal,
      step: (n = 1) => change({ done: (this.items.get(id)?.done ?? 0) + n }),
      total: (n) => change({ total: n }),
      phase: (text) => change({ phase: text }),
      recount: (unit, total, done = 0) => change({ unit, total, done, startedDone: done }),
      end: () => this.finish(id, running() && control.signal.aborted ? 'cancelled' : 'done'),
      fail: (err, routed = false) => {
        if (!running()) return
        const item = this.items.get(id)!
        this.finish(id, 'failed', errorReport(err).message)
        if (!routed) this.host.failed(item, err)
      }
    }
  }

  /**
   * Runs `work` reported as `spec`: ended when it settles, failed (and the error thrown on) when it throws; `routed` when
   * whoever awaits it routes the error itself (the work only shows it failed).
   */
  async run<T>(spec: WorkSpec, work: (handle: WorkHandle) => T | Promise<T>, routed = false): Promise<T> {
    const handle = this.start(spec)
    try {
      const out = await work(handle)
      handle.end()
      return out
    } catch (err) {
      if (handle.signal.aborted) handle.end()
      else handle.fail(err, routed)
      throw err
    }
  }

  /** `run` for work that runs straight through (nothing awaited): ended when it returns, failed (and thrown on) when it throws. */
  runNow<T>(spec: WorkSpec, work: (handle: WorkHandle) => T, routed = false): T {
    const handle = this.start(spec)
    try {
      const out = work(handle)
      handle.end()
      return out
    } catch (err) {
      if (handle.signal.aborted) handle.end()
      else handle.fail(err, routed)
      throw err
    }
  }

  /** Cancels running work that can be cancelled: its signal aborts and its own `cancel` is called. False when it can't be. */
  cancel(id: string): boolean {
    const item = this.items.get(id)
    const control = this.cancels.get(id)
    if (!item || item.state !== 'running' || !item.cancellable || !control) return false
    control.abort()
    control.stop?.()
    return true
  }

  /** Takes ended work off the list. False when there is none of that id, or it still runs. */
  dismiss(id: string): boolean {
    const item = this.items.get(id)
    if (!item || item.state === 'running') return false
    this.items.delete(id)
    this.changed()
    return true
  }

  /** The same work starts again: what is left of its last time goes, so tries never pile up. */
  private replace(spec: WorkSpec): void {
    for (const [id, item] of this.items) {
      if (workStays(item) && item.label === spec.label && item.area === spec.area && item.subject === (spec.subject ?? null)) this.items.delete(id)
    }
  }

  private finish(id: string, state: WorkItem['state'], error: string | null = null): void {
    const item = this.items.get(id)
    if (!item || item.state !== 'running') return
    this.items.set(id, { ...item, state, error, ended: this.now() })
    this.cancels.delete(id)
    this.changed()
    const later = this.host.later ?? ((run: () => void, ms: number) => void setTimeout(run, ms))
    later(() => this.changed(), WORK_KEPT_MS + 1)
  }

  /** Drops finished work listed longer than `WORK_KEPT_MS`, but what stays until dismissed. */
  private prune(): void {
    const now = this.now()
    for (const [id, item] of this.items) if (item.ended !== null && now - item.ended > WORK_KEPT_MS && !workStays(item)) this.items.delete(id)
  }

  private changed(): void {
    const list = this.list()
    for (const heard of [...this.listeners]) heard(list)
  }
}
