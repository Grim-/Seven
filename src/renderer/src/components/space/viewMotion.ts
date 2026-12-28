import type { Bounds, Point, Size } from '@shared/shapes'
import type { View, ZoomLimits } from './ViewCamera'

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
