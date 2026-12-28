import { noteFailure } from '../../store/problems'

/**
 * Draws asked for by many at once (every chunk on screen when the view crosses from far pictures to tiles), done as fast
 * as the window has room for between frames, never all at once: each time the browser has spare time it runs them in the
 * order asked for as long as that time lasts, and the rest wait for the next. One owner has at most one draw waiting;
 * asking again replaces it.
 */
export class FrameDraws {
  private readonly waiting = new Map<object, () => void>()
  private asked: number | null = null

  ask(owner: object, draw: () => void): void {
    this.waiting.delete(owner)
    this.waiting.set(owner, draw)
    if (this.asked === null) this.asked = requestIdleCallback(this.run)
  }

  cancel(owner: object): void {
    this.waiting.delete(owner)
  }

  private readonly run = (deadline: IdleDeadline): void => {
    this.asked = null
    for (const [owner, draw] of this.waiting) {
      this.waiting.delete(owner)
      try {
        draw()
      } catch (err) {
        noteFailure('maps', 'Could not draw part of the map')(err)
      }
      if (deadline.timeRemaining() <= 0) break
    }
    if (this.waiting.size && this.asked === null) this.asked = requestIdleCallback(this.run)
  }
}

/** The window's one queue of map draws. */
export const frameDraws = new FrameDraws()
