import { createElement, type ReactNode } from 'react'
import { brushHash } from '@shared/extensions/brushes'
import type { Point } from '@shared/shapes'
import type { PictureChoice } from '../../../canvasEditor/PictureGrid'
import type { MapToolContext } from '../MapTool'
import { snapAnchorPoint } from '../propPlacement'
import { BoxScatterPicture, LineScatterPicture, ScatterPicture } from '../toolPictures'
import { MapBrush, sizeAdjust, type BrushAdjust, type BrushMixEntry } from './MapBrush'

/** The largest scatter brush, in tiles across. */
export const SCATTER_MAX_SIZE = 32

export type ScatterPlaceMode = 'scatter' | 'line' | 'box'

export const SCATTER_MODE_CHOICES: readonly PictureChoice<ScatterPlaceMode>[] = [
  {
    value: 'scatter',
    label: 'Scatter',
    picture: createElement(ScatterPicture, { on: true }),
    hint: 'Click drops one · drag scatters inside the brush circle · Shift-drag erases'
  },
  {
    value: 'line',
    label: 'Line / Row',
    picture: createElement(LineScatterPicture),
    hint: 'Drag a straight row spaced every Spacing tiles (fences, walls, columns, lamps)'
  },
  {
    value: 'box',
    label: 'Box Fill',
    picture: createElement(BoxScatterPicture),
    hint: 'Drag a rectangle to fill (even lattice with Grid Snap ON, organic scatter with Grid Snap OFF · Shift-box erases)'
  }
]

/** What every scatter brush has: how it places (`scatter`, `line`, `box`), what it places, brush size, and spacing. */
export interface ScatterBrushOptions {
  placeMode?: ScatterPlaceMode
  mix: BrushMixEntry[]
  /** Across, in tiles (used in `scatter` mode and `Shift` circle-erase). */
  size: number
  /** Distance between placed items, in tiles. */
  spacing: number
}

/** One thing a stroke places: which of the mix, where (its pivot/center anchor), and any pre-rolled transform. */
export interface ScatterSpot {
  value: string
  at: Point
  scale?: number
  rotation?: number
}

/** Something on the map a scatter brush can erase: its thing key, where it is and which of its choices it is (null: none). */
export interface ScatterPlaced {
  key: string
  at: Point
  value: string | null
}

/** Deterministic `[0, 1)` float from `(index, salt, seed)` so line/box previews stay steady while dragging. */
export function scatterRand(index: number, salt: number, seed: number): number {
  return (brushHash(index, salt, seed) % 100000) / 100000
}

/**
 * Evenly spaced anchor points from `start` toward `end` every `stepPx` pixels, plus the line angle in degrees `[0, 360)`.
 */
export function lineScatterPoints(start: Point, end: Point, stepPx: number): { points: Point[]; angleDeg: number } {
  const dx = end.x - start.x
  const dy = end.y - start.y
  const dist = Math.hypot(dx, dy)
  const step = Math.max(4, stepPx)
  if (dist < 1) return { points: [{ x: Math.round(start.x), y: Math.round(start.y) }], angleDeg: 0 }
  const angleDeg = ((Math.round((Math.atan2(dy, dx) * 180) / Math.PI) % 360) + 360) % 360
  const count = Math.floor(dist / step)
  const points: Point[] = []
  for (let i = 0; i <= count; i++) {
    const along = (i * step) / dist
    points.push({
      x: Math.round(start.x + dx * along),
      y: Math.round(start.y + dy * along)
    })
  }
  return { points, angleDeg }
}

/**
 * Fills the axis-aligned box from `start` to `end` with anchor points spaced by `stepPx`:
 * - `gridded === true`: crisp orthogonal lattice starting from `(minX, minY)`.
 * - `gridded === false`: deterministic stratified jittered scatter respecting minimum spacing.
 */
export function boxScatterPoints(start: Point, end: Point, stepPx: number, gridded: boolean, seed = 1337): Point[] {
  const minX = Math.min(start.x, end.x)
  const maxX = Math.max(start.x, end.x)
  const minY = Math.min(start.y, end.y)
  const maxY = Math.max(start.y, end.y)
  const step = Math.max(6, stepPx)
  const w = maxX - minX
  const h = maxY - minY
  if (w < 4 && h < 4) return [{ x: Math.round(start.x), y: Math.round(start.y) }]

  const points: Point[] = []
  if (gridded) {
    const cols = Math.floor(w / step)
    const rows = Math.floor(h / step)
    for (let r = 0; r <= rows; r++) {
      const y = Math.round(minY + r * step)
      for (let c = 0; c <= cols; c++) {
        points.push({ x: Math.round(minX + c * step), y })
      }
    }
    return points
  }

  const cols = Math.max(1, Math.floor(w / step) + 1)
  const rows = Math.max(1, Math.floor(h / step) + 1)
  const minDist = step * 0.68
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const jx = (brushHash(c, r, seed + 101) % 1000) / 1000
      const jy = (brushHash(c, r, seed + 709) % 1000) / 1000
      const px = Math.round(minX + (c + 0.15 + jx * 0.7) * step)
      const py = Math.round(minY + (r + 0.15 + jy * 0.7) * step)
      if (px > maxX || py > maxY) continue
      if (points.some((p) => Math.hypot(p.x - px, p.y - py) < minDist)) continue
      points.push({ x: px, y: py })
    }
  }
  if (points.length === 0) points.push({ x: Math.round((minX + maxX) / 2), y: Math.round((minY + maxY) / 2) })
  return points
}

/**
 * A brush that places separate things (props, spawners) in `scatter`, `line`, or `box` mode:
 * Shift-drag erases, Ctrl+Shift-drag erases only what the brush holds.
 */
export abstract class ScatterBrush<Opts extends ScatterBrushOptions, Ctx extends MapToolContext = MapToolContext> extends MapBrush<Ctx, Opts> {
  readonly mixes = true

  /** What of its kind is on the map now. */
  abstract placed(ctx: Ctx): ScatterPlaced[]
  /** Places spots as one undo step (or joining an active stroke with `more`). Gives what was placed (thing keys). */
  abstract place(ctx: Ctx, opts: Opts, spots: ScatterSpot[], more: boolean): string[]
  /** What the pointer carries for a value, drawn centered on `(0, 0)` as it will be placed. */
  abstract held(ctx: Ctx, opts: Opts, value: string): ReactNode

  /**
   * Rolls any per-spot variation (scale, rotation) when a spot is sampled during a stroke.
   * `rand` supplies deterministic `[0, 1)` numbers for `line` / `box` previews (`Math.random` in freehand scatter);
   * `lineAngleDeg` is provided in `line` mode for props that align along the dragged row.
   */
  rollSpot(_opts: Opts, value: string, at: Point, _rand: (salt: number) => number = () => Math.random(), _lineAngleDeg?: number): ScatterSpot {
    return { value, at }
  }

  /** Transient ghost for a rolled spot during an in-progress scatter stroke (defaults to `held`). */
  preview(ctx: Ctx, opts: Opts, spot: ScatterSpot): ReactNode {
    return this.held(ctx, opts, spot.value)
  }

  /** Snaps a single-click or hover anchor according to `ctx.gridSnap` (`altHeld` inverts). */
  snapPoint(ctx: Ctx, _opts: Opts, _value: string | null, raw: Point, altHeld: boolean): Point {
    return snapAnchorPoint(raw, ctx.map.tile, ctx.gridSnap, altHeld)
  }

  /** The map squares one `value` placed at `at` would block, shown under the pointer (none by default). */
  blocks(_ctx: Ctx, _opts: Opts, _value: string, _at: Point): { col: number; row: number }[] {
    return []
  }

  mix(opts: Opts): readonly BrushMixEntry[] {
    return opts.mix
  }

  withMix(_ctx: Ctx, _opts: Opts, mix: readonly BrushMixEntry[]): Partial<Opts> {
    return { mix: [...mix] } as Partial<Opts>
  }

  adjusts(): readonly BrushAdjust<Opts>[] {
    return [sizeAdjust<Opts>(SCATTER_MAX_SIZE)]
  }
}
