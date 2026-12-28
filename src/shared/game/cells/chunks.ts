import { COLLISION_CHUNK, chunkKey, readChunkKey } from '../../mapLayers/chunk'
import type { MapData } from '../../maps'
import type { Point } from '../../shapes'
import type { MapCell, MapSubdivision } from '../geography'
import type { CellArea } from './CellGrid'
import { packChunk } from './cellChunk'

/** How a map's cells are split: its chunks' size, in map pixels. */
export interface CellChunking {
  chunkWidth: number
  chunkHeight: number
}

/** A map's chunks, in map pixels: the same `COLLISION_CHUNK` tiles a side as its collision patches. */
export function chunkSizeOf(map: Pick<MapData, 'tile'>): { chunkWidth: number; chunkHeight: number } {
  return { chunkWidth: COLLISION_CHUNK * Math.max(1, map.tile.w || 1), chunkHeight: COLLISION_CHUNK * Math.max(1, map.tile.h || 1) }
}

/** The chunk's column and row, from its key. */
export function chunkPlace(key: string): { column: number; row: number } {
  const at = readChunkKey(key)
  if (!at) throw new Error(`"${key}" is not a cell chunk.`)
  return { column: at[0], row: at[1] }
}

/** The chunk a point lies in (a point on a chunk line is in the chunk right or below it). */
export function chunkAt(chunking: CellChunking, p: Point): string {
  return chunkKey(Math.floor(p.x / chunking.chunkWidth), Math.floor(p.y / chunking.chunkHeight))
}

/** A chunk's area. */
export function chunkArea(chunking: CellChunking, key: string): CellArea {
  const { column, row } = chunkPlace(key)
  return { x: column * chunking.chunkWidth, y: row * chunking.chunkHeight, w: chunking.chunkWidth, h: chunking.chunkHeight }
}

/** The chunks an area reaches into (its edges included), whether or not they hold cells. */
export function chunksTouching(chunking: CellChunking, area: CellArea): string[] {
  const c1 = Math.floor((area.x + area.w) / chunking.chunkWidth)
  const r1 = Math.floor((area.y + area.h) / chunking.chunkHeight)
  const keys: string[] = []
  for (let r = Math.floor(area.y / chunking.chunkHeight); r <= r1; r++) for (let c = Math.floor(area.x / chunking.chunkWidth); c <= c1; c++) keys.push(chunkKey(c, r))
  return keys
}

/** How far a corner may sit past its chunk's edge and still be on it. */
const ON_LINE = 1e-6

/** The chunk a cell lies wholly inside, or null when it crosses a chunk line. */
export function chunkOfCell(chunking: CellChunking, cell: MapCell): string | null {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
  for (const p of cell.outline) {
    x0 = Math.min(x0, p.x)
    y0 = Math.min(y0, p.y)
    x1 = Math.max(x1, p.x)
    y1 = Math.max(y1, p.y)
  }
  const key = chunkAt(chunking, { x: (x0 + x1) / 2, y: (y0 + y1) / 2 })
  const area = chunkArea(chunking, key)
  const inside = x0 >= area.x - ON_LINE && y0 >= area.y - ON_LINE && x1 <= area.x + chunking.chunkWidth + ON_LINE && y1 <= area.y + chunking.chunkHeight + ON_LINE
  return inside ? key : null
}

/** The chunk a cell lies wholly inside; refused when it would cross a chunk line. */
export function requireChunkOf(chunking: CellChunking, cell: MapCell): string {
  const key = chunkOfCell(chunking, cell)
  if (key === null) throw new Error(`Cells can't cross the map's chunk lines (every ${COLLISION_CHUNK} tiles).`)
  return key
}

/** The cells, kept compactly by the chunk each lies in. Refused when a cell would cross a chunk line. */
export function withCells(grid: MapSubdivision, cells: readonly MapCell[]): MapSubdivision {
  const lists: Record<string, MapCell[]> = {}
  for (const cell of cells) (lists[requireChunkOf(grid.parameters, cell)] ??= []).push(cell)
  return { ...grid, chunks: Object.fromEntries(Object.entries(lists).map(([key, list]) => [key, packChunk(list)])) }
}
