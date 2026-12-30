import type { Bounds, Point, Size } from '@shared/shapes'
import type { View, ZoomLimits } from './ViewCamera'

/** How quickly an eased zoom closes in on its goal, per second (as Play's camera does). */
const ZOOM_SMOOTH = 14
/** An eased zoom this close to its goal is there. */
const ZOOM_THERE = 0.001
/** How far a zoom may go, in or out, before what is drawn for a zoom is drawn again for the new one. */
const ZOOM_REDRAW = 1.25

/** `view` a frame of `dt` milliseconds nearer to the scale `goal`, the point at `about` (frame pixels) kept where it is; exactly at `goal` once it is close. */
export function easedZoom(view: View, goal: number, about: Point, dt: number): View {
  const left = Math.log(goal / view.scale)
  const scale = Math.abs(left) < ZOOM_THERE ? goal : view.scale * Math.exp(left * (1 - Math.exp((-dt / 1000) * ZOOM_SMOOTH)))
  const k = scale / view.scale
  return { scale, x: about.x - (about.x - view.x) * k, y: about.y - (about.y - view.y) * k }
}

/** How long an eased zoom's first frame counts for: a frame's own time can be before the wheel turned that started it. */
const FIRST_FRAME_MS = 1000 / 60

/** A zoom easing to where the hand has turned it so far, a display frame at a time (`step`); turned further, it goes on from where it is (`to`). */
export class ZoomMotion {
  private last: number | null = null

  constructor(
    private goal: number,
    private about: Point
  ) {}

  /** The scale it is going to. */
  get scale(): number {
    return this.goal
  }

  to(scale: number, about: Point): void {
    this.goal = scale
    this.about = about
  }

  /** `view` at the display frame `now`, kept where `hold` lets it be; `done` once it is there, or held back from it. */
  step(now: number, view: View, hold: (next: View, about: Point) => View): { view: View; done: boolean } {
    const dt = this.last === null ? FIRST_FRAME_MS : now - this.last
    if (dt <= 0) return { view, done: false }
    this.last = now
    const next = hold(easedZoom(view, this.goal, this.about, dt), this.about)
    return { view: next, done: next.scale === this.goal || next.scale === view.scale }
  }
}

/** Whether a scale has moved far enough from the one things were `drawn` for that they need drawing again mid-zoom. */
export const zoomOutgrown = (drawn: number, scale: number): boolean => Math.max(scale / drawn, drawn / scale) >= ZOOM_REDRAW

/** How much of the frame the whole takes when fitted. */
const FIT_ROOM = 0.96
/** How far a drag past the edge still moves, per pixel pulled. */
const EDGE_GIVE = 0.3

/** The scale at which something `size` big fits in `frame`, with a little room. */
export const fitScale = (size: Size, frame: Size): number => Math.min(frame.w / size.w, frame.h / size.h) * FIT_ROOM

/** The whole of `box` fitted in `frame`, in the middle. */
export function fitView(box: Bounds, frame: Size): View {
  const scale = fitScale(box, frame)
  return { scale, x: (frame.w - box.w * scale) / 2 - box.x * scale, y: (frame.h - box.h * scale) / 2 - box.y * scale }
}

/** `view` zoomed to stay within `limits`, the point at `about` (frame pixels) kept where it is. */
export function withinZoom(view: View, limits: ZoomLimits, about: Point): View {
  const scale = Math.min(limits.max, Math.max(limits.min, view.scale))
  if (scale === view.scale) return view
  const k = scale / view.scale
  return { scale, x: about.x - (about.x - view.x) * k, y: about.y - (about.y - view.y) * k }
}

/** How far `pan` is past the range from `low` to `high`; 0 inside it. */
const past = (pan: number, low: number, high: number) => (pan < low ? pan - low : pan > high ? pan - high : 0)

/**
 * `view` with the middle of the frame held on `box`: held there outright, or with `soft` let past the edge by a little of
 * how far it was pulled (a drag feels the edge and springs back when let go).
 */
export function heldInEdge(view: View, frame: Size, box: Bounds, soft = false): View {
  const give = soft ? EDGE_GIVE : 0
  const hold = (pan: number, half: number, from: number, extent: number) => {
    const over = past(pan, half - (from + extent) * view.scale, half - from * view.scale)
    return pan - over + over * give
  }
  return { ...view, x: hold(view.x, frame.w / 2, box.x, box.w), y: hold(view.y, frame.h / 2, box.y, box.h) }
}

/** The view part way (`t`, 0 to 1, already eased) from `from` to `to`: the zoom by ratio, the middle point straight. */
export function viewBetween(from: View, to: View, frame: Size, t: number): View {
  const mid = (v: View): Point => ({ x: (frame.w / 2 - v.x) / v.scale, y: (frame.h / 2 - v.y) / v.scale })
  const a = mid(from)
  const b = mid(to)
  const scale = from.scale * (to.scale / from.scale) ** t
  const at = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }
  return { scale, x: frame.w / 2 - at.x * scale, y: frame.h / 2 - at.y * scale }
}

/** Eases out: quick at first, settling at the end. */
export const easeOut = (t: number): number => 1 - (1 - t) ** 3

/** A pan's speed (pixels a millisecond) from its last moves, newest last; none from a single move. */
export function panSpeed(moves: readonly { x: number; y: number; t: number }[]): Point {
  if (moves.length < 2) return { x: 0, y: 0 }
  const a = moves[0]
  const b = moves[moves.length - 1]
  const dt = b.t - a.t
  return dt > 0 ? { x: (b.x - a.x) / dt, y: (b.y - a.y) / dt } : { x: 0, y: 0 }
}

/** Two fingers: how far apart they are and the point between them. */
export function pinchOf(a: Point, b: Point): { gap: number; mid: Point } {
  return { gap: Math.hypot(b.x - a.x, b.y - a.y), mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } }
}

/** The view a pinch makes: zoomed by how the gap grew, the point under the first middle kept under the new middle. */
export function pinchedView(origin: View, start: { gap: number; mid: Point }, now: { gap: number; mid: Point }, limits: ZoomLimits): View {
  const scale = Math.min(limits.max, Math.max(limits.min, origin.scale * (now.gap / Math.max(start.gap, 1))))
  const at = { x: (start.mid.x - origin.x) / origin.scale, y: (start.mid.y - origin.y) / origin.scale }
  return { scale, x: now.mid.x - at.x * scale, y: now.mid.y - at.y * scale }
}
