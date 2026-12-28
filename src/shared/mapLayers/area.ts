import type { Bounds, Size } from '../shapes'
import { MAP_REACH, tileOf } from './chunk'
import type { TileArea } from './collision'

/** The area `columns` × `rows` tiles big from tile 0,0. */
export const areaFrom0 = (columns: number, rows: number): TileArea => ({ column: 0, row: 0, columns, rows })

/** Whether a tile lies in an area. */
export const areaHolds = (area: TileArea, column: number, row: number): boolean =>
  column >= area.column && row >= area.row && column < area.column + area.columns && row < area.row + area.rows

/** The tiles two areas share; null when they share none. */
export function areaShared(a: TileArea, b: TileArea): TileArea | null {
  const column = Math.max(a.column, b.column)
  const row = Math.max(a.row, b.row)
  const columns = Math.min(a.column + a.columns, b.column + b.columns) - column
  const rows = Math.min(a.row + a.rows, b.row + b.rows) - row
  return columns > 0 && rows > 0 ? { column, row, columns, rows } : null
}

/** The smallest area holding both. */
export function areaAround(a: TileArea, b: TileArea): TileArea {
  const column = Math.min(a.column, b.column)
  const row = Math.min(a.row, b.row)
  return { column, row, columns: Math.max(a.column + a.columns, b.column + b.columns) - column, rows: Math.max(a.row + a.rows, b.row + b.rows) - row }
}

/** Every tile a map can reach: where anything may be painted or put, the map growing to hold it. */
export const REACH_AREA: TileArea = { column: -MAP_REACH, row: -MAP_REACH, columns: MAP_REACH * 2, rows: MAP_REACH * 2 }

/** The smallest area holding these tiles (`tileNumber`); null with none. */
export function tilesArea(tiles: Iterable<number>): TileArea | null {
  let [c0, r0, c1, r1] = [Infinity, Infinity, -Infinity, -Infinity]
  for (const tile of tiles) {
    const [column, row] = tileOf(tile)
    c0 = Math.min(c0, column)
    r0 = Math.min(r0, row)
    c1 = Math.max(c1, column)
    r1 = Math.max(r1, row)
  }
  return c1 < c0 ? null : { column: c0, row: r0, columns: c1 - c0 + 1, rows: r1 - r0 + 1 }
}

/** An area grown to hold these tiles (`tileNumber`) too; itself when it already does. */
export function areaHolding(area: TileArea, tiles: Iterable<number>): TileArea {
  const own = tilesArea(tiles)
  if (!own) return area
  const grown = areaAround(area, own)
  return sameArea(grown, area) ? area : grown
}

export const sameArea = (a: TileArea, b: TileArea): boolean => a.column === b.column && a.row === b.row && a.columns === b.columns && a.rows === b.rows

/** An area in pixels, its tiles `tile` big. */
export function areaBounds(area: TileArea, tile: Size): Bounds {
  const w = Math.max(1, tile.w)
  const h = Math.max(1, tile.h)
  return { x: area.column * w, y: area.row * h, w: area.columns * w, h: area.rows * h }
}

/** The tiles a box in pixels reaches into. */
export function areaUnder(box: Bounds, tile: Size): TileArea {
  const w = Math.max(1, tile.w)
  const h = Math.max(1, tile.h)
  const column = Math.floor(box.x / w)
  const row = Math.floor(box.y / h)
  return { column, row, columns: Math.max(1, Math.ceil((box.x + box.w) / w) - column), rows: Math.max(1, Math.ceil((box.y + box.h) / h) - row) }
}

/** Throws unless an area is whole tiles, holds at least one, and stays within a map's reach. */
export function checkArea(area: TileArea, name: string): void {
  const { column, row, columns, rows } = area
  if (![column, row, columns, rows].every(Number.isInteger) || columns < 1 || rows < 1) throw new Error(`${name} has no sound area.`)
  if (column < -MAP_REACH || row < -MAP_REACH || column + columns > MAP_REACH || row + rows > MAP_REACH) {
    throw new Error(`${name} would reach further than a map can: ${MAP_REACH.toLocaleString('en')} tiles each way from its 0,0.`)
  }
}
