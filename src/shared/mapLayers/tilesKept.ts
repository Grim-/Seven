import { areaHolds } from './area'
import { chunkInside, chunkPart } from './chunk'
import type { TileArea } from './collision'

/** Which tiles of a space stay when some are taken away. */
export interface TilesKept {
  tile(column: number, row: number): boolean
  /** Every tile of a chunk stays, so the chunk is left as it is. */
  whole(key: string): boolean
  /** Some tile of a chunk may stay; when none does, the chunk goes. */
  any(key: string): boolean
}

/** Only what lies in `area` stays. */
export const keptIn = (area: TileArea): TilesKept => ({
  tile: (column, row) => areaHolds(area, column, row),
  whole: (key) => chunkInside(area, key),
  any: (key) => chunkPart(area, key) !== null
})

/** What lies in `gone` goes, but for what lies in `but` too; everything else stays. */
export const keptPast = (gone: TileArea, but: TileArea): TilesKept => ({
  tile: (column, row) => !areaHolds(gone, column, row) || areaHolds(but, column, row),
  whole: (key) => {
    const part = chunkPart(gone, key)
    const left = part && chunkPart(but, key)
    if (!part) return true
    return left !== null && left.column <= part.column && left.row <= part.row && left.column + left.columns >= part.column + part.columns && left.row + left.rows >= part.row + part.rows
  },
  any: (key) => !chunkInside(gone, key) || chunkPart(but, key) !== null
})
