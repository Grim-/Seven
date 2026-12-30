import type { Bounds, Point } from '../shapes'
import type { TileArea } from './collision'

/**
 * Maps are split into square chunks of this many tiles a side: their tiles, collision paint, patches and cells alike.
 * What is read, saved and baked at once: big, so a map is a handful of them (a 1000 × 1000 map is 64). Stored maps are
 * cut by it, so changing it means converting them.
 */
export const COLLISION_CHUNK = 128

/** Tiles a side of the squares a chunk's tiles are drawn in, and how far past the screen a view reaches: small, so only what is near the screen is drawn. */
export const VIEW_PIECE = 32

/** How many tiles a map can reach each way from its tile 0,0: past it a tile no longer has a number of its own (`tileNumber`). */
export const MAP_REACH = 1 << 20

/** `MAP_REACH` in chunks. */
const CHUNK_REACH = MAP_REACH / COLLISION_CHUNK

const TILE_STRIDE = MAP_REACH * 2
const CHUNK_STRIDE = CHUNK_REACH * 2

/** A tile as one number, the same whatever the map's size; `tileOf` reads it back. */
export const tileNumber = (column: number, row: number): number => (row + MAP_REACH) * TILE_STRIDE + column + MAP_REACH

/** The column and row of a tile number. */
export function tileOf(tile: number): [number, number] {
  const across = tile % TILE_STRIDE
  return [across - MAP_REACH, (tile - across) / TILE_STRIDE - MAP_REACH]
}

/** A chunk (its chunk column and row) as one number, the same whatever the map's size; `chunkOf` reads it back. */
export const chunkNumber = (cx: number, cy: number): number => (cy + CHUNK_REACH) * CHUNK_STRIDE + cx + CHUNK_REACH

/** The chunk column and chunk row of a chunk number. */
export function chunkOf(chunk: number): [number, number] {
  const across = chunk % CHUNK_STRIDE
  return [across - CHUNK_REACH, (chunk - across) / CHUNK_STRIDE - CHUNK_REACH]
}

/** The chunk key at a chunk column and chunk row. */
export const chunkKey = (cx: number, cy: number): string => `${cx},${cy}`

const KEY = /^(0|-?[1-9]\d{0,6}),(0|-?[1-9]\d{0,6})$/

/** A chunk key's chunk column and chunk row; null when it isn't one, or lies past a map's reach. The one place a key is read. */
export function readChunkKey(key: string): [number, number] | null {
  const m = KEY.exec(key)
  if (!m) return null
  const cx = Number(m[1])
  const cy = Number(m[2])
  return cx >= -CHUNK_REACH && cy >= -CHUNK_REACH && cx < CHUNK_REACH && cy < CHUNK_REACH ? [cx, cy] : null
}

export const isChunkKey = (key: unknown): key is string => typeof key === 'string' && readChunkKey(key) !== null

/** The key of the chunk holding a tile. */
export const chunkKeyAt = (column: number, row: number): string => chunkKey(Math.floor(column / COLLISION_CHUNK), Math.floor(row / COLLISION_CHUNK))

/** The number of the chunk holding a tile. */
export const chunkNumberAt = (column: number, row: number): number => chunkNumber(Math.floor(column / COLLISION_CHUNK), Math.floor(row / COLLISION_CHUNK))

/** A tile's place in its (whole) chunk, row by row. The mask counts from the chunk's corner below 0 too, where `%` would not. */
export const chunkSlot = (column: number, row: number): number => (row & (COLLISION_CHUNK - 1)) * COLLISION_CHUNK + (column & (COLLISION_CHUNK - 1))

/** The column and row of the top-left tile of chunk `key`; refused when it is not a chunk key. */
export function chunkCorner(key: string): [number, number] {
  const at = readChunkKey(key)
  if (!at) throw new Error(`"${key}" is not a map chunk.`)
  return [at[0] * COLLISION_CHUNK, at[1] * COLLISION_CHUNK]
}

/** The one tile under a map point (map pixels). */
export function tileUnder(point: Point, tile: { w: number; h: number }): TileArea {
  return { column: Math.floor(point.x / tile.w), row: Math.floor(point.y / tile.h), columns: 1, rows: 1 }
}

/** The tiles (column, row, columns, rows) a view of the map (map pixels) covers, with one `VIEW_PIECE` round it so panning never shows an empty edge. */
export function tilesInView(area: Bounds, tile: { w: number; h: number }): TileArea {
  const column = Math.floor(area.x / (tile.w || 1)) - VIEW_PIECE
  const row = Math.floor(area.y / (tile.h || 1)) - VIEW_PIECE
  return {
    column,
    row,
    columns: Math.floor((area.x + area.w) / (tile.w || 1)) + VIEW_PIECE + 1 - column,
    rows: Math.floor((area.y + area.h) / (tile.h || 1)) + VIEW_PIECE + 1 - row
  }
}

/** One chunk of a layer, in tiles. */
export interface TileChunk extends TileArea {
  /** `"<chunk column>,<chunk row>"`. */
  key: string
}

const wholeChunk = (cx: number, cy: number): TileChunk => ({ key: chunkKey(cx, cy), column: cx * COLLISION_CHUNK, row: cy * COLLISION_CHUNK, columns: COLLISION_CHUNK, rows: COLLISION_CHUNK })

/** Chunk `key`, whole; null when it is not a chunk key. */
export function chunkIn(key: string): TileChunk | null {
  const at = readChunkKey(key)
  return at && wholeChunk(...at)
}

/** The part of chunk `key` inside `within`; null when it is not a chunk key or lies outside. */
export function chunkPart(within: TileArea, key: string): TileChunk | null {
  const chunk = chunkIn(key)
  if (!chunk) return null
  const column = Math.max(chunk.column, within.column)
  const row = Math.max(chunk.row, within.row)
  const columns = Math.min(chunk.column + chunk.columns, within.column + within.columns) - column
  const rows = Math.min(chunk.row + chunk.rows, within.row + within.rows) - row
  return columns > 0 && rows > 0 ? { key, column, row, columns, rows } : null
}

/** The squares `side` tiles big, on the lines every `side` tiles from 0,0, that an area reaches. */
function squaresOver(area: TileArea, side: number): [number, number][] {
  const out: [number, number][] = []
  for (let r = Math.floor(area.row / side); r * side < area.row + area.rows; r++) {
    for (let c = Math.floor(area.column / side); c * side < area.column + area.columns; c++) out.push([c, r])
  }
  return out
}

/** The tiles two areas share; empty when they share none. */
function sharedOrNone(a: TileArea, b: TileArea): TileArea {
  const column = Math.max(a.column, b.column)
  const row = Math.max(a.row, b.row)
  return {
    column,
    row,
    columns: Math.max(0, Math.min(a.column + a.columns, b.column + b.columns) - column),
    rows: Math.max(0, Math.min(a.row + a.rows, b.row + b.rows) - row)
  }
}

/** The chunks (whole ones) of a map's area `within` that a view (pixels) sees (`tilesInView`). With no view, every chunk of `within`. */
export function chunksInView(within: TileArea, tile: { w: number; h: number }, view: Bounds | null): TileChunk[] {
  const seen = view ? sharedOrNone(within, tilesInView(view, tile)) : within
  if (!seen.columns || !seen.rows) return []
  return squaresOver(seen, COLLISION_CHUNK).map(([c, r]) => wholeChunk(c, r))
}

/** How many chunks `chunksInView` gives, without making them. */
export function chunkCountInView(within: TileArea, tile: { w: number; h: number }, view: Bounds | null): number {
  const seen = view ? sharedOrNone(within, tilesInView(view, tile)) : within
  if (!seen.columns || !seen.rows) return 0
  const { columns, rows } = wholeChunksOf(seen)
  return (columns / COLLISION_CHUNK) * (rows / COLLISION_CHUNK)
}

/** The `VIEW_PIECE` squares of a chunk that a view (pixels) sees (`tilesInView`), to draw it in; each keyed on its own. With no view, all of them. */
export function piecesInView(chunk: TileChunk, tile: { w: number; h: number }, view: Bounds | null): TileChunk[] {
  const seen = view ? sharedOrNone(chunk, tilesInView(view, tile)) : chunk
  if (!seen.columns || !seen.rows) return []
  return squaresOver(seen, VIEW_PIECE).map(([c, r]) => ({ key: chunkKey(c, r), column: c * VIEW_PIECE, row: r * VIEW_PIECE, columns: VIEW_PIECE, rows: VIEW_PIECE }))
}

/** What a set of chunks covers, in pixels; null with none. */
export function chunksSpan(chunks: readonly TileChunk[], tile: { w: number; h: number }): Bounds | null {
  if (!chunks.length) return null
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity]
  for (const c of chunks) {
    x0 = Math.min(x0, c.column)
    y0 = Math.min(y0, c.row)
    x1 = Math.max(x1, c.column + c.columns)
    y1 = Math.max(y1, c.row + c.rows)
  }
  return { x: x0 * tile.w, y: y0 * tile.h, w: (x1 - x0) * tile.w, h: (y1 - y0) * tile.h }
}

/** The tiles a set of chunks covers, the smallest area holding them all; null with none. */
export function keysSpan(keys: Iterable<string>): TileArea | null {
  let [c0, r0, c1, r1] = [Infinity, Infinity, -Infinity, -Infinity]
  for (const key of keys) {
    const at = readChunkKey(key)
    if (!at) continue
    c0 = Math.min(c0, at[0])
    r0 = Math.min(r0, at[1])
    c1 = Math.max(c1, at[0] + 1)
    r1 = Math.max(r1, at[1] + 1)
  }
  if (c1 <= c0) return null
  return { column: c0 * COLLISION_CHUNK, row: r0 * COLLISION_CHUNK, columns: (c1 - c0) * COLLISION_CHUNK, rows: (r1 - r0) * COLLISION_CHUNK }
}

/** An area out to the edges of the chunks it reaches. */
export function wholeChunksOf(area: TileArea): TileArea {
  const down = (n: number) => Math.floor(n / COLLISION_CHUNK) * COLLISION_CHUNK
  const up = (n: number) => Math.ceil(n / COLLISION_CHUNK) * COLLISION_CHUNK
  const column = down(area.column)
  const row = down(area.row)
  return { column, row, columns: up(area.column + area.columns) - column, rows: up(area.row + area.rows) - row }
}

/** The keys of the chunks an area (in tiles) reaches, inside `within` when given. Never asked of a whole map: only of what is seen, edited or made. */
export function chunkKeysOver(area: TileArea, within: TileArea = area): string[] {
  const c0 = Math.max(within.column, area.column)
  const r0 = Math.max(within.row, area.row)
  const c1 = Math.min(within.column + within.columns, area.column + area.columns)
  const r1 = Math.min(within.row + within.rows, area.row + area.rows)
  const keys: string[] = []
  if (c1 <= c0 || r1 <= r0) return keys
  for (let cy = Math.floor(r0 / COLLISION_CHUNK); cy * COLLISION_CHUNK < r1; cy++) {
    for (let cx = Math.floor(c0 / COLLISION_CHUNK); cx * COLLISION_CHUNK < c1; cx++) keys.push(chunkKey(cx, cy))
  }
  return keys
}

/** The keys of the chunks of `within` that lie within `reach` tiles of any of these tiles (`tileNumber`). */
export function chunkKeysNear(within: TileArea, tiles: readonly number[], reach: number): string[] {
  const keys = new Set<string>()
  for (const tile of tiles) {
    const [column, row] = tileOf(tile)
    for (const key of chunkKeysOver({ column: column - reach, row: row - reach, columns: reach * 2 + 1, rows: reach * 2 + 1 }, within)) keys.add(key)
  }
  return [...keys]
}

/** Whether chunk `key` lies wholly in an area. */
export function chunkInside(area: TileArea, key: string): boolean {
  const part = chunkPart(area, key)
  return part !== null && part.columns === COLLISION_CHUNK && part.rows === COLLISION_CHUNK
}
