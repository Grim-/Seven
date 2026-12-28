import { areaFrom0, areaHolds } from './area'
import { COLLISION_CHUNK, MAP_REACH, chunkIn, chunkKeyAt, chunkPart, chunkSlot, type TileChunk } from './chunk'
import type { TileArea } from './collision'

/** How a grid is cut into chunks: where a cell lies, and where each chunk lies. */
export interface ChunkCut {
  /** The cells it has. */
  readonly area: TileArea
  /** The chunk a cell lies in and the cell's index in it (row by row); null outside the grid. */
  place(column: number, row: number): { key: string; index: number } | null
  /** Chunk `key`'s corner and size; null when the key is not a chunk key or lies outside the grid. */
  chunk(key: string): TileChunk | null
}

const inArea = (area: TileArea, column: number, row: number) => Number.isInteger(column) && Number.isInteger(row) && areaHolds(area, column, row)

/**
 * A grid `columns` × `rows` cells big from 0,0, its chunks cut at its edge: an edge chunk is only as big as what is left.
 * For what keeps a size of its own and never grows (a made map); a map's layers are cut with `wholeCut`.
 */
export function edgeCut(columns: number, rows: number): ChunkCut {
  const area = areaFrom0(columns, rows)
  return {
    area,
    place(column, row) {
      if (!inArea(area, column, row)) return null
      const width = Math.min(COLLISION_CHUNK, columns - Math.floor(column / COLLISION_CHUNK) * COLLISION_CHUNK)
      return { key: chunkKeyAt(column, row), index: (row & (COLLISION_CHUNK - 1)) * width + (column & (COLLISION_CHUNK - 1)) }
    },
    chunk: (key) => chunkPart(area, key)
  }
}

/** Every tile a map can reach. */
const ANYWHERE: TileArea = { column: -MAP_REACH, row: -MAP_REACH, columns: MAP_REACH * 2, rows: MAP_REACH * 2 }

/** Chunks all whole, whatever the size of what they are in (a map's tiles and painted collision); `area`, when given, is all that can be read or written. */
export function wholeCut(area: TileArea = ANYWHERE): ChunkCut {
  return {
    area,
    place: (column, row) => (inArea(area, column, row) ? { key: chunkKeyAt(column, row), index: chunkSlot(column, row) } : null),
    chunk: (key) => (chunkPart(area, key) ? chunkIn(key) : null)
  }
}
