import { noteFailure } from '../../store/problems'

const BG_SLICE_MS = 4

/** A draw waiting its turn. One too long for a single turn does a part at a time: `true` while more of it is left. */
export type FrameDraw = (() => boolean) | (() => void)

type ScheduledHandle = { kind: 'idle'; id: number } | { kind: 'timer'; id: ReturnType<typeof setTimeout> }

/**
 * Schedules map canvas draws across idle slices between frames so many chunks/pieces coming into view never stall the
 * main thread.
 * - Primary lane (`ask`): on-screen pieces and chunks (used by both Studios and Play's `MapView`), always runs first and
 *   is never paused by an unrelated viewport's drag gesture.
 * - Background lane (`askBackground`): off-screen ring bakes, runs only when the primary lane is empty and no viewport
 *   holds an active motion token (`pauseBackground`), yielding after `BG_SLICE_MS`.
 */
export class FrameDraws {
  private readonly waiting = new Map<object, FrameDraw>()
  private readonly background = new Map<object, FrameDraw>()
  private readonly pausedBy = new Set<object>()
  private asked: ScheduledHandle | null = null

  ask(owner: object, draw: FrameDraw): void {
    this.background.delete(owner)
    this.waiting.delete(owner)
    this.waiting.set(owner, draw)
    this.schedule()
  }

  askBackground(owner: object, draw: FrameDraw): void {
    if (this.waiting.has(owner)) return
    this.background.delete(owner)
    this.background.set(owner, draw)
    this.schedule()
  }

  cancel(owner: object): void {
    this.waiting.delete(owner)
    this.background.delete(owner)
  }

  /** Pauses off-screen background bakes while a viewport is actively panning/zooming; never stalls on-screen draws. */
  pauseBackground(token: object): void {
    this.pausedBy.add(token)
  }

  /** Resumes off-screen background bakes once the viewport gesture finishes or unmounts. */
  resumeBackground(token: object): void {
    if (!this.pausedBy.delete(token)) return
    if (this.pausedBy.size === 0 && this.background.size > 0) this.schedule()
  }

  get backgroundPaused(): boolean {
    return this.pausedBy.size > 0
  }

  private schedule(): void {
    if (this.asked !== null) return
    if (this.waiting.size === 0 && (this.background.size === 0 || this.pausedBy.size > 0)) return
    if (typeof requestIdleCallback === 'function') {
      this.asked = { kind: 'idle', id: requestIdleCallback(this.run) }
    } else {
      this.asked = {
        kind: 'timer',
        id: setTimeout(() => {
          const end = performance.now() + 8
          this.run({ didTimeout: false, timeRemaining: () => Math.max(0, end - performance.now()) })
        }, 16)
      }
    }
  }

  /** Does a draw part by part until it is done, let go of, or `spent`; one not done keeps its place in `lane`. */
  private work(lane: Map<object, FrameDraw>, owner: object, draw: FrameDraw, spent: () => boolean, what: string): void {
    while (lane.get(owner) === draw) {
      let more = false
      try {
        more = draw() === true
      } catch (err) {
        noteFailure('maps', what)(err)
      }
      // A draw may have asked for its next one, or been cancelled, while it ran.
      if (!more && lane.get(owner) === draw) lane.delete(owner)
      if (spent()) return
    }
  }

  private readonly run = (deadline: IdleDeadline): void => {
    this.asked = null
    const over = () => deadline.timeRemaining() <= 0
    for (const [owner, draw] of this.waiting) {
      this.work(this.waiting, owner, draw, over, 'Could not draw part of the map')
      if (over()) break
    }
    if (this.waiting.size === 0 && this.pausedBy.size === 0 && this.background.size > 0 && deadline.timeRemaining() > 0) {
      const start = performance.now()
      const spent = () => performance.now() - start >= BG_SLICE_MS || over()
      for (const [owner, draw] of this.background) {
        this.work(this.background, owner, draw, spent, 'Could not bake map background')
        if (spent()) break
      }
    }
    this.schedule()
  }
}

/** The window's one queue of map draws. */
export const frameDraws = new FrameDraws()
