import type { Point, Size } from '../../shapes'
import { area, Boundary, cross, shareCorners } from '../cellRings'
import { clipPlane } from '../voronoi'
import type { CellArea } from './CellGrid'

/** Less of a tile than this (a share of its area) is rounding, not room. */
const SLIVER = 1e-4

/** The part of a ring on the sides of a convex outline facing in (it may run back along those sides). */
const clippedTo = (ring: Point[], outline: readonly Point[]): Point[] =>
  outline.reduce<Point[]>((left, a, i) => (left.length ? clipPlane(left, (p) => -cross(a, outline[(i + 1) % outline.length], p)) : left), ring)

/** Rings that touch, joined into the outlines and holes round them all. */
export function joinedRings(rings: Point[][]): Point[][] {
  const boundary = new Boundary()
  for (const ring of shareCorners(rings)) boundary.addRing(ring)
  return boundary.rings()
}

/**
 * The room left for new cells in a chunk that keeps some of its own: where the cells being replaced were, tile by tile
 * (tile 0, 0 is the chunk's top-left), whatever shape their borders were given.
 */
export class CellRoom {
  private readonly parts = new Map<number, Point[][] | 'all'>()
  private readonly columns: number

  /** `rings`: those of the cells being replaced, in map pixels; `chunk`: the chunk they are in; `tile`: its tiles' size. */
  constructor(rings: readonly Point[][], chunk: CellArea, private readonly tile: Size) {
    this.columns = Math.ceil(chunk.w / tile.w)
    const pieces = new Map<number, Point[][]>()
    for (const ring of rings) {
      const own = ring.map((p) => ({ x: p.x - chunk.x, y: p.y - chunk.y }))
      const xs = own.map((p) => p.x)
      const ys = own.map((p) => p.y)
      const right = Math.min(this.columns, Math.ceil(Math.max(...xs) / tile.w))
      const bottom = Math.min(Math.ceil(chunk.h / tile.h), Math.ceil(Math.max(...ys) / tile.h))
      for (let y = Math.max(0, Math.floor(Math.min(...ys) / tile.h)); y < bottom; y++) {
        for (let x = Math.max(0, Math.floor(Math.min(...xs) / tile.w)); x < right; x++) {
          const piece = clippedTo(own, this.outlineOf(x, y))
          if (piece.length < 3 || area(piece) === 0) continue
          const at = y * this.columns + x
          const list = pieces.get(at)
          if (list) list.push(piece)
          else pieces.set(at, [piece])
        }
      }
    }
    // `area` is twice a ring's own, a hole's below 0.
    const whole = 2 * tile.w * tile.h
    for (const [at, list] of pieces) {
      const share = list.reduce((sum, ring) => sum + area(ring), 0) / whole
      if (share > 1 - SLIVER) this.parts.set(at, 'all')
      else if (share > SLIVER) this.parts.set(at, joinedRings(list))
    }
  }

  private outlineOf(x: number, y: number): Point[] {
    const { w, h } = this.tile
    return [{ x: x * w, y: y * h }, { x: (x + 1) * w, y: y * h }, { x: (x + 1) * w, y: (y + 1) * h }, { x: x * w, y: (y + 1) * h }]
  }

  /** Whether there is any room in a tile. */
  has(x: number, y: number): boolean {
    return this.parts.has(y * this.columns + x)
  }

  /** The tiles with room in them. */
  *tiles(): IterableIterator<[x: number, y: number]> {
    for (const at of this.parts.keys()) yield [at % this.columns, Math.floor(at / this.columns)]
  }

  /** The part of `poly` (a convex outline inside the tile) there is room for, as rings. */
  within(x: number, y: number, poly: Point[]): Point[][] {
    const part = this.parts.get(y * this.columns + x)
    if (!part || poly.length < 3) return []
    return part === 'all' ? [poly] : part.map((ring) => clippedTo(ring, poly)).filter((ring) => ring.length >= 3)
  }
}
