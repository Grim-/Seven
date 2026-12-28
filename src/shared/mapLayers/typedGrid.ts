import type { ChunkCut } from './chunkCut'
import type { ChunkGrid } from './chunkGrid'
import { SparseGrid, type ChunkParts, type WritablePart } from './sparseGrid'

/** A typed array kind a grid can be kept in. */
export type TypedArrayOf = Float32Array | Float64Array | Int8Array | Int16Array | Int32Array | Uint8Array | Uint16Array | Uint32Array | Uint8ClampedArray

/** A typed array kind's constructor. */
export type TypedCtorOf<P extends TypedArrayOf> = new (length: number) => P

const sameNumber = (a: number, b: number) => a === b || (Number.isNaN(a) && Number.isNaN(b))

/** Chunks kept as one typed array kind: `empty` is what a cell with nothing in it holds (NaN for a grid of fractions, 0 otherwise). */
export function typedParts<P extends TypedArrayOf>(Ctor: TypedCtorOf<P>, empty: number): ChunkParts<number, P & WritablePart<number>> {
  return {
    empty,
    blank: (cells) => {
      const part = new Ctor(cells)
      if (empty !== 0) part.fill(empty)
      return part
    },
    copy: (part, cells) => {
      const copy = new Ctor(cells)
      if (part.length < cells) copy.fill(empty)
      for (let i = 0; i < Math.min(cells, part.length); i++) copy[i] = part[i]
      return copy
    },
    same: sameNumber
  }
}

/** A grid kept a chunk at a time in typed arrays (`typedParts`); `holds` says which chunks are held. */
export function typedGrid<P extends TypedArrayOf>(
  cut: ChunkCut,
  Ctor: TypedCtorOf<P>,
  empty: number,
  chunks: Readonly<Record<string, ArrayLike<number>>>,
  holds?: (key: string) => boolean
): ChunkGrid<number> {
  return new SparseGrid(cut, typedParts(Ctor, empty), chunks, holds)
}
