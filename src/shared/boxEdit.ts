import type { Bounds, Point, Size } from './shapes'

/** Which part of a box is dragged: its body, or one of its eight handles. */
export type BoxGrip = 'move' | 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw'

export const BOX_HANDLES: readonly Exclude<BoxGrip, 'move'>[] = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w']

export interface BoxEditOptions {
  /** The box stays inside these. */
  within?: Bounds
  /** Smallest width and height. */
  min?: number
  /** Corner handles keep the box's shape. */
  keepAspect?: boolean
}

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n))

/** A box with one grip dragged by `delta`. */
export function editBox(box: Bounds, grip: BoxGrip, delta: Point, options: BoxEditOptions = {}): Bounds {
  const { within, min = 0, keepAspect = false } = options
  if (grip === 'move') {
    if (!within) return { ...box, x: box.x + delta.x, y: box.y + delta.y }
    return { ...box, x: clamp(box.x + delta.x, within.x, within.x + within.w - box.w), y: clamp(box.y + delta.y, within.y, within.y + within.h - box.h) }
  }
  let left = box.x
  let top = box.y
  let right = box.x + box.w
  let bottom = box.y + box.h
  const lo = within ?? { x: -Infinity, y: -Infinity, w: Infinity, h: Infinity }
  const maxRight = within ? within.x + within.w : Infinity
  const maxBottom = within ? within.y + within.h : Infinity
  if (grip.includes('w')) left = clamp(left + delta.x, lo.x, right - min)
  if (grip.includes('e')) right = clamp(right + delta.x, left + min, maxRight)
  if (grip.includes('n')) top = clamp(top + delta.y, lo.y, bottom - min)
  if (grip.includes('s')) bottom = clamp(bottom + delta.y, top + min, maxBottom)
  const corner = grip.length === 2
  if (keepAspect && corner && box.w > 0 && box.h > 0) {
    const ratio = box.w / box.h
    const w = Math.max(right - left, (bottom - top) * ratio)
    const h = w / ratio
    if (grip.includes('w')) left = right - w
    else right = left + w
    if (grip.includes('n')) top = bottom - h
    else bottom = top + h
  }
  return { x: left, y: top, w: right - left, h: bottom - top }
}

/** Lines a dragged box's edges and centre snap to, in the box's units. */
export interface SnapLines {
  x: readonly number[]
  y: readonly number[]
}

const nearest = (value: number, lines: readonly number[], tolerance: number): number | null => {
  let best: number | null = null
  for (const line of lines) if (Math.abs(line - value) <= tolerance && (best === null || Math.abs(line - value) < Math.abs(best - value))) best = line
  return best
}

/** A dragged box pulled onto the nearest lines: moved by its edges or centre, resized by the edges being dragged. */
export function snapBox(box: Bounds, grip: BoxGrip, lines: SnapLines, tolerance: { x: number; y: number }): Bounds {
  if (grip === 'move') {
    const dx = [box.x, box.x + box.w / 2, box.x + box.w].map((v) => ({ v, to: nearest(v, lines.x, tolerance.x) })).filter((s) => s.to !== null).sort((a, b) => Math.abs(a.to! - a.v) - Math.abs(b.to! - b.v))[0]
    const dy = [box.y, box.y + box.h / 2, box.y + box.h].map((v) => ({ v, to: nearest(v, lines.y, tolerance.y) })).filter((s) => s.to !== null).sort((a, b) => Math.abs(a.to! - a.v) - Math.abs(b.to! - b.v))[0]
    return { ...box, x: box.x + (dx ? dx.to! - dx.v : 0), y: box.y + (dy ? dy.to! - dy.v : 0) }
  }
  let left = box.x
  let top = box.y
  let right = box.x + box.w
  let bottom = box.y + box.h
  if (grip.includes('w')) left = nearest(left, lines.x, tolerance.x) ?? left
  if (grip.includes('e')) right = nearest(right, lines.x, tolerance.x) ?? right
  if (grip.includes('n')) top = nearest(top, lines.y, tolerance.y) ?? top
  if (grip.includes('s')) bottom = nearest(bottom, lines.y, tolerance.y) ?? bottom
  return { x: left, y: top, w: Math.max(0, right - left), h: Math.max(0, bottom - top) }
}

/** The usual guide lines of an area: its edges and centre lines. */
export const frameLines = (area: Bounds): SnapLines => ({
  x: [area.x, area.x + area.w / 2, area.x + area.w],
  y: [area.y, area.y + area.h / 2, area.y + area.h]
})

/** Guide lines along every edge of each box, added to `base`. */
export const withBoxLines = (base: SnapLines, boxes: readonly Bounds[]): SnapLines => ({
  x: [...base.x, ...boxes.flatMap((b) => [b.x, b.x + b.w])],
  y: [...base.y, ...boxes.flatMap((b) => [b.y, b.y + b.h])]
})

/**
 * The new scale of a turned box after its corner handle is dragged by `delta` (screen pixels at `unitsPerPx`):
 * it grows by whichever side is pulled farther, never below `min`. `centred` boxes grow on both sides.
 */
export function scaleBy(size: Size, scale: number, rotationDeg: number, delta: Point, options: { unitsPerPx?: number; min?: number; centred?: boolean } = {}): number {
  const { unitsPerPx = 1, min = 0.01, centred = false } = options
  const turn = (-rotationDeg * Math.PI) / 180
  const pull = (centred ? 2 : 1) * unitsPerPx
  const lx = (delta.x * Math.cos(turn) - delta.y * Math.sin(turn)) * pull
  const ly = (delta.x * Math.sin(turn) + delta.y * Math.cos(turn)) * pull
  const w = size.w * scale
  const h = size.h * scale
  const k = Math.max(w > 0 ? (w + lx) / w : 0, h > 0 ? (h + ly) / h : 0)
  return Math.max(min, scale * k)
}

/** The turn, in degrees clockwise from up (0–359), that points from `center` to `pointer`; in `step`s unless `free`. */
export function turnTo(center: Point, pointer: Point, free: boolean, step = 15): number {
  const angle = (Math.atan2(pointer.y - center.y, pointer.x - center.x) * 180) / Math.PI + 90
  const snapped = free ? angle : Math.round(angle / step) * step
  return ((Math.round(snapped) % 360) + 360) % 360
}
