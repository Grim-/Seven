import type { ChunkCut } from './chunkCut'

/** Writes cells of a grid in an edit (`ChunkGrid.edit`): what is written so far, and a cell set (whether it changed). */
export interface ChunkEdit<T> {
  at(column: number, row: number): T
  set(column: number, row: number, value: T): boolean
}

/**
 * A grid of values kept a chunk at a time (a layer's tiles, its painted collision, a made map's grid): it never holds
 * more than its chunks, however big it is, and never changes: an edit gives a new grid sharing every chunk it left.
 */
export interface ChunkGrid<T> {
  readonly cut: ChunkCut
  /** What a cell with nothing in it holds. */
  readonly empty: T
  /** The value at a cell: `empty` outside the grid, in a chunk it doesn't keep, or one not held (`held` tells which). */
  at(column: number, row: number): T
  /** Whether the chunk under a cell is held: a chunk held that isn't kept is empty; one not held is not known. */
  held(column: number, row: number): boolean
  /** Whether chunk `key` is kept (holds anything). */
  has(key: string): boolean
  /** Chunk `key`'s cells, row by row (the same object until an edit writes it); null when it isn't kept. */
  chunk(key: string): ArrayLike<T> | null
  /** The keys of the chunks kept. */
  keys(): string[]
  /** The grid with one cell set; itself when it already holds that. */
  set(column: number, row: number, value: T): ChunkGrid<T>
  /**
   * The grid with what `write` sets in chunks `keys`: each chunk written copied once, every other kept as it is (the
   * same object), one left with nothing in it dropped; itself when nothing changed. Throws `GridChunksNotHeld` when a
   * chunk of `keys` isn't held, and when `write` sets a cell outside them.
   */
  edit(keys: readonly string[], write: (cells: ChunkEdit<T>) => void): ChunkGrid<T>
}

/** An edit of a grid reached chunks it doesn't hold (`keys`): hold them and edit again. */
export class GridChunksNotHeld extends Error {
  constructor(readonly keys: readonly string[]) {
    super('This change reaches chunks that are not loaded yet.')
  }
}

/** A grid's chunks by key, each the grid's own (the same objects). */
export function gridChunks<T>(grid: ChunkGrid<T>): Record<string, ArrayLike<T>> {
  const out: Record<string, ArrayLike<T>> = {}
  for (const key of grid.keys()) out[key] = grid.chunk(key)!
  return out
}
