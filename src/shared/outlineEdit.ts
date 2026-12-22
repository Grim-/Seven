import { snapBox, type SnapLines } from './boxEdit'
import type { Bounds, Point } from './shapes'

/** The smallest box around an outline's points. */
export function outlineBounds(points: readonly Point[]): Bounds {
  if (!points.length) return { x: 0, y: 0, w: 0, h: 0 }
  const xs = points.map((p) => p.x)
  const ys = points.map((p) => p.y)
  const x = Math.min(...xs)
  const y = Math.min(...ys)
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y }
}

const inside = (p: Point, within?: Bounds): Point =>
  within ? { x: Math.min(within.x + within.w, Math.max(within.x, p.x)), y: Math.min(within.y + within.h, Math.max(within.y, p.y)) } : p

/** An outline moved by `delta`, kept whole inside `within`, its box snapped to `snap` lines when given. */
export function movedOutline(points: readonly Point[], delta: Point, options: { within?: Bounds; snap?: SnapLines; tolerance?: Point } = {}): Point[] {
  const { within, snap, tolerance = { x: 0, y: 0 } } = options
  const b = outlineBounds(points)
  let to = { ...b, x: b.x + delta.x, y: b.y + delta.y }
  if (snap) to = snapBox(to, 'move', snap, tolerance)
  if (within) to = { ...to, x: Math.min(within.x + within.w - b.w, Math.max(within.x, to.x)), y: Math.min(within.y + within.h - b.h, Math.max(within.y, to.y)) }
  return points.map((p) => ({ x: p.x + to.x - b.x, y: p.y + to.y - b.y }))
}

/** An outline with point `index` moved to `to`, kept inside `within`, snapped to `snap` lines when given. */
export function movedOutlinePoint(points: readonly Point[], index: number, to: Point, options: { within?: Bounds; snap?: SnapLines; tolerance?: Point } = {}): Point[] {
  const { within, snap, tolerance = { x: 0, y: 0 } } = options
  const snapped = snap ? snapBox({ ...to, w: 0, h: 0 }, 'move', snap, tolerance) : to
  const at = inside({ x: snapped.x, y: snapped.y }, within)
  return points.map((p, i) => (i === index ? at : p))
}

/** An outline with a new point halfway along the edge after point `index`. */
export function withPointAfter(points: readonly Point[], index: number): Point[] {
  const a = points[index]
  const b = points[(index + 1) % points.length]
  if (!a || !b) return [...points]
  return [...points.slice(0, index + 1), { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, ...points.slice(index + 1)]
}

/** An outline without point `index`, unless that would leave fewer than `min` points. */
export function withoutPoint(points: readonly Point[], index: number, min = 3): Point[] {
  return points.length > min ? points.filter((_, i) => i !== index) : [...points]
}
