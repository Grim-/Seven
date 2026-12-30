import { areaHolds, areaShared } from '@shared/mapLayers/area'
import { tileNumber } from '@shared/mapLayers/chunk'
import type { TileArea } from '@shared/mapLayers/collision'
import { cornersArea } from './wangAutoTile'

/**
 * Hollow rectangular perimeter tiles from `(c0, r0)` to `(c1, r1)` with wall thickness `thickness` (`>= 1`),
 * clipped to `area`.
 */
export function hollowRectTiles(c0: number, r0: number, c1: number, r1: number, thickness: number, area: TileArea): number[] {
  const outer = cornersArea(c0, r0, c1, r1)
  const clipped = areaShared(outer, area)
  const out: number[] = []
  if (!clipped) return out
  const t = Math.max(1, Math.floor(thickness))
  const innerLeft = outer.column + t
  const innerRight = outer.column + outer.columns - 1 - t
  const innerTop = outer.row + t
  const innerBottom = outer.row + outer.rows - 1 - t
  for (let r = clipped.row; r < clipped.row + clipped.rows; r++) {
    for (let c = clipped.column; c < clipped.column + clipped.columns; c++) {
      if (c < innerLeft || c > innerRight || r < innerTop || r > innerBottom) {
        out.push(tileNumber(c, r))
      }
    }
  }
  return out
}

/**
 * Filled ellipse tiles bounded by the inclusive rectangle from `(c0, r0)` to `(c1, r1)`, clipped to `area`.
 */
export function ellipseTiles(c0: number, r0: number, c1: number, r1: number, area: TileArea): number[] {
  const outer = cornersArea(c0, r0, c1, r1)
  const clipped = areaShared(outer, area)
  const out: number[] = []
  if (!clipped) return out
  const cx = outer.column + (outer.columns - 1) / 2
  const cy = outer.row + (outer.rows - 1) / 2
  const rx = Math.max(0.5, outer.columns / 2)
  const ry = Math.max(0.5, outer.rows / 2)
  for (let r = clipped.row; r < clipped.row + clipped.rows; r++) {
    const ny = (r - cy) / ry
    const ny2 = ny * ny
    for (let c = clipped.column; c < clipped.column + clipped.columns; c++) {
      const nx = (c - cx) / rx
      if (nx * nx + ny2 <= 1.0001) out.push(tileNumber(c, r))
    }
  }
  return out
}

/**
 * Hollow ellipse / ring tiles bounded by `(c0, r0)..(c1, r1)` with radial wall thickness `thickness` (`>= 1`),
 * clipped to `area`.
 */
export function hollowEllipseTiles(c0: number, r0: number, c1: number, r1: number, thickness: number, area: TileArea): number[] {
  const outer = cornersArea(c0, r0, c1, r1)
  const clipped = areaShared(outer, area)
  const out: number[] = []
  if (!clipped) return out
  const t = Math.max(1, Math.floor(thickness))
  const cx = outer.column + (outer.columns - 1) / 2
  const cy = outer.row + (outer.rows - 1) / 2
  const rx = Math.max(0.5, outer.columns / 2)
  const ry = Math.max(0.5, outer.rows / 2)
  const irx = rx - t
  const iry = ry - t
  const solid = irx <= 0 || iry <= 0
  for (let r = clipped.row; r < clipped.row + clipped.rows; r++) {
    const dy = r - cy
    const ny = dy / ry
    const ny2 = ny * ny
    for (let c = clipped.column; c < clipped.column + clipped.columns; c++) {
      const dx = c - cx
      const nx = dx / rx
      if (nx * nx + ny2 > 1.0001) continue
      if (!solid) {
        const inx = dx / irx
        const iny = dy / iry
        if (inx * inx + iny * iny <= 1.0001) continue
      }
      out.push(tileNumber(c, r))
    }
  }
  return out
}

function addSegmentTiles(out: Set<number>, c0: number, r0: number, c1: number, r1: number, area: TileArea): void {
  let x = c0
  let y = r0
  const dx = Math.abs(c1 - c0)
  const dy = Math.abs(r1 - r0)
  const sx = c0 < c1 ? 1 : -1
  const sy = r0 < r1 ? 1 : -1
  let err = dx - dy
  let guard = (dx + dy + 2) * 2
  while (guard-- > 0) {
    if (areaHolds(area, x, y)) out.add(tileNumber(x, y))
    if (x === c1 && y === r1) break
    const e2 = 2 * err
    if (e2 > -dy) {
      err -= dy
      x += sx
    }
    if (e2 < dx) {
      err += dx
      y += sy
    }
  }
}

/**
 * Rasterizes any closed freehand or polygon loop of tile coordinates into `tileNumber`s inside `area`,
 * combining a closed Bresenham perimeter (so thin tails or 2-point strokes always paint cleanly) with
 * an even-odd scanline fill across tile centers `(c + 0.5, r + 0.5)`.
 */
export function polygonFillTiles(points: readonly { col: number; row: number }[], area: TileArea): number[] {
  if (points.length === 0) return []
  const out = new Set<number>()
  if (points.length === 1) {
    const p = points[0]!
    if (areaHolds(area, p.col, p.row)) out.add(tileNumber(p.col, p.row))
    return [...out]
  }

  let minC = Infinity
  let maxC = -Infinity
  let minR = Infinity
  let maxR = -Infinity
  for (let i = 0; i < points.length; i++) {
    const a = points[i]!
    const b = points[(i + 1) % points.length]!
    addSegmentTiles(out, a.col, a.row, b.col, b.row, area)
    if (a.col < minC) minC = a.col
    if (a.col > maxC) maxC = a.col
    if (a.row < minR) minR = a.row
    if (a.row > maxR) maxR = a.row
  }

  if (points.length < 3) return [...out]

  const clipped = areaShared(
    { column: minC, row: minR, columns: maxC - minC + 1, rows: maxR - minR + 1 },
    area
  )
  if (!clipped) return [...out]

  const xs: number[] = []
  for (let r = clipped.row; r < clipped.row + clipped.rows; r++) {
    const scanY = r + 0.5
    xs.length = 0
    for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
      const pi = points[i]!
      const pj = points[j]!
      // Nudge vertex Y slightly off half-integers? Vertex centers are already at `.5`, so test at `r + 0.5 + 1e-6`
      // so horizontal edges and exact `.5` vertices never double-count or miss parity!
      const yi = pi.row + 0.5
      const yj = pj.row + 0.5
      const y = scanY + 1e-5
      if ((yi > y) !== (yj > y)) {
        const xi = pi.col + 0.5
        const xj = pj.col + 0.5
        xs.push(xi + ((y - yi) * (xj - xi)) / (yj - yi))
      }
    }
    xs.sort((a, b) => a - b)
    const cMin = clipped.column
    const cMax = clipped.column + clipped.columns - 1
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const startCol = Math.max(cMin, Math.ceil(xs[k]! - 0.5))
      const endCol = Math.min(cMax, Math.floor(xs[k + 1]! - 0.5))
      for (let c = startCol; c <= endCol; c++) {
        out.add(tileNumber(c, r))
      }
    }
  }

  return [...out]
}
