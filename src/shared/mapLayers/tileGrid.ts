import type { TileChunks, TileLayerData } from '../maps'
import { COLLISION_CHUNK, chunkIn, chunkKey, chunkKeyAt, chunkKeysOver, chunkPart, chunkSlot } from './chunk'
import { wholeCut } from './chunkCut'
import type { ChunkGrid } from './chunkGrid'
import { NUMBER_PARTS, numberGrid } from './numberGrid'
import { ChunkWriter } from './sparseGrid'
import type { TileArea } from './collision'
import type { TilesKept } from './tilesKept'

/** Tiles kept a chunk at a time: a tile layer, or anything shaped like one. How far they reach is its map layer's to say. */
export type TileGrid = Pick<TileLayerData, 'chunks'>

/** How many tiles a chunk holds. */
const CHUNK_TILES = COLLISION_CHUNK * COLLISION_CHUNK

/** A tile grid as a `ChunkGrid`; `holds` says which chunks are held (every one when not given). */
export function tileGridOf(grid: TileGrid, holds?: (key: string) => boolean): ChunkGrid<number> {
  return numberGrid(wholeCut(), grid.chunks, holds)
}

/** The gid at a tile of a grid: 0 where it has none, or in a chunk it doesn't keep. */
export function tileAt(grid: TileGrid, column: number, row: number): number {
  return grid.chunks[chunkKeyAt(column, row)]?.[chunkSlot(column, row)] ?? 0
}

/** Calls `visit` with each tile that has a gid, chunk by chunk: in `area` (tiles) only when given, else in every chunk kept. */
export function eachTile(grid: TileGrid, visit: (column: number, row: number, gid: number) => void, area?: TileArea): void {
  const keys = area ? chunkKeysOver(area).filter((key) => grid.chunks[key]) : Object.keys(grid.chunks)
  for (const key of keys) {
    const chunk = area ? chunkPart(area, key) : chunkIn(key)
    const part = grid.chunks[key]
    if (!chunk || !part) continue
    for (let row = chunk.row; row < chunk.row + chunk.rows; row++) {
      for (let column = chunk.column; column < chunk.column + chunk.columns; column++) {
        const gid = part[chunkSlot(column, row)]
        if (gid) visit(column, row, gid)
      }
    }
  }
}

/**
 * Writes tiles into a grid a chunk at a time, never changing it (a `ChunkWriter` over its chunks): each chunk written is
 * copied once, every other one is kept as it was (the same object), and a chunk left with no tiles is dropped. `done`
 * gives the grid as written. `area` is where tiles may go: its map layer's.
 */
export class TileWriter extends ChunkWriter<number, number[], readonly number[]> {
  constructor(grid: TileGrid, area: TileArea) {
    super(wholeCut(area), NUMBER_PARTS, grid.chunks)
  }

  get area(): TileArea {
    return this.cut.area
  }

  /** Puts a gid (0 for none; anything else that is not a gid is none) on a tile; a tile outside the area is left. Whether it changed. */
  override set(column: number, row: number, gid: number): boolean {
    return super.set(column, row, Number.isInteger(gid) && gid > 0 ? gid : 0)
  }

  /** `grid` (the grid written into) with the tiles as written; itself when nothing was written. */
  done<T extends TileGrid>(grid: T): T {
    return this.written().length ? { ...grid, chunks: this.chunks() } : grid
  }
}

/**
 * Whole chunks of numbers with only what `keep` keeps left: a chunk kept whole is left as it is (the same object),
 * one partly kept loses the rest, and one left with nothing goes.
 */
export function trimmedChunks<P extends readonly number[]>(chunks: Readonly<Record<string, P>>, keep: TilesKept): Record<string, P | number[]> {
  const out: Record<string, P | number[]> = {}
  for (const [key, part] of Object.entries(chunks)) {
    if (keep.whole(key)) {
      out[key] = part
      continue
    }
    const chunk = keep.any(key) && chunkIn(key)
    if (!chunk) continue
    const left = part.map((n, i) => (keep.tile(chunk.column + (i % COLLISION_CHUNK), chunk.row + Math.floor(i / COLLISION_CHUNK)) ? n : 0))
    if (left.some((n) => n !== 0)) out[key] = left
  }
  return out
}

/** Chunk arrays already checked (`checkTileChunk`): chunks are never changed in place, so one checked stays right. */
const checked = new WeakSet<readonly number[]>()

/** Throws unless `key` is a chunk's and `part` its tiles: a whole chunk, every tile a gid or 0. */
export function checkTileChunk(key: string, part: unknown): asserts part is readonly number[] {
  if (!chunkIn(key)) throw new Error(`"${key}" is not a map chunk.`)
  if (!Array.isArray(part) || part.length !== CHUNK_TILES) throw new Error(`Tile chunk ${key} is not a whole chunk of ${CHUNK_TILES} tiles`)
  if (checked.has(part)) return
  if (!part.every((t) => typeof t === 'number' && Number.isInteger(t) && t >= 0)) throw new Error(`Tile chunk ${key} holds something that is not a tile`)
  checked.add(part)
}

/**
 * A row-by-row list of tiles (`columns` × `rows` from tile 0,0, as a file or a generator gives them) cut into chunks;
 * anything that is not a gid is no tile, and chunks with no tiles are left out.
 */
export function chunkedTiles(columns: number, rows: number, list: ArrayLike<unknown>): TileChunks {
  const out: Record<string, readonly number[]> = {}
  for (let r0 = 0; r0 < rows; r0 += COLLISION_CHUNK) {
    for (let c0 = 0; c0 < columns; c0 += COLLISION_CHUNK) {
      const part = new Array<number>(CHUNK_TILES).fill(0)
      let any = false
      for (let row = r0; row < Math.min(rows, r0 + COLLISION_CHUNK); row++) {
        for (let column = c0; column < Math.min(columns, c0 + COLLISION_CHUNK); column++) {
          const t = list[row * columns + column]
          const gid = typeof t === 'number' && t > 0 ? Math.floor(t) : 0
          part[chunkSlot(column, row)] = gid
          if (gid) any = true
        }
      }
      if (any) out[chunkKey(c0 / COLLISION_CHUNK, r0 / COLLISION_CHUNK)] = part
    }
  }
  return out
}
