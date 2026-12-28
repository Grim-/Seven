import type { ChunkCut } from './chunkCut'
import type { ChunkGrid } from './chunkGrid'
import { SparseGrid, type ChunkParts } from './sparseGrid'

/** Chunks kept as plain arrays of whole numbers, 0 for nothing (tiles, painted collision). */
export const NUMBER_PARTS: ChunkParts<number, number[]> = {
  empty: 0,
  blank: (cells) => new Array<number>(cells).fill(0),
  copy: (part, cells) => Array.from({ length: cells }, (_, i) => part[i] ?? 0),
  same: (a, b) => a === b
}

/** A grid kept a chunk at a time in plain arrays (`NUMBER_PARTS`); `holds` says which chunks are held. */
export function numberGrid(cut: ChunkCut, chunks: Readonly<Record<string, ArrayLike<number>>>, holds?: (key: string) => boolean): ChunkGrid<number> {
  return new SparseGrid(cut, NUMBER_PARTS, chunks, holds)
}
