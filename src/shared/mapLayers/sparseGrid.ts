import type { ChunkCut } from './chunkCut'
import { GridChunksNotHeld, type ChunkEdit, type ChunkGrid } from './chunkGrid'

/** A chunk's cells that can be written: an array or a typed array. */
export interface WritablePart<T> {
  [index: number]: T
  readonly length: number
}

/** How one storage shape keeps a chunk's cells (`numberGrid`, `typedGrid`). */
export interface ChunkParts<T, P extends WritablePart<T>> {
  readonly empty: T
  /** A chunk `cells` big with nothing in it. */
  blank(cells: number): P
  /** A copy of a chunk to write into, `cells` big (a shorter one kept before is filled out with nothing). */
  copy(part: ArrayLike<T>, cells: number): P
  /** Whether two values are the same (NaN is NaN). */
  same(a: T, b: T): boolean
}

/**
 * Writes cells into chunks without changing them: each chunk written is copied once, every other is left as it was.
 * `within` (keys) when given are the only chunks it may write.
 */
export class ChunkWriter<T, P extends WritablePart<T> & K, K extends ArrayLike<T> = ArrayLike<T>> implements ChunkEdit<T> {
  private readonly own = new Map<string, P>()

  constructor(
    readonly cut: ChunkCut,
    private readonly parts: ChunkParts<T, P>,
    private readonly kept: Readonly<Record<string, K>>,
    private readonly within?: ReadonlySet<string>
  ) {}

  at(column: number, row: number): T {
    const at = this.cut.place(column, row)
    if (!at) return this.parts.empty
    const part = this.own.get(at.key) ?? this.kept[at.key]
    return (part ? part[at.index] : undefined) ?? this.parts.empty
  }

  set(column: number, row: number, value: T): boolean {
    const at = this.cut.place(column, row)
    if (!at) return false
    if (this.within && !this.within.has(at.key)) throw new GridChunksNotHeld([at.key])
    let part = this.own.get(at.key)
    if (!part) {
      const kept = this.kept[at.key]
      if (this.parts.same((kept ? kept[at.index] : undefined) ?? this.parts.empty, value)) return false
      const chunk = this.cut.chunk(at.key)!
      part = kept ? this.parts.copy(kept, chunk.columns * chunk.rows) : this.parts.blank(chunk.columns * chunk.rows)
      this.own.set(at.key, part)
    }
    if (this.parts.same(part[at.index], value)) return false
    part[at.index] = value
    return true
  }

  /** The keys of the chunks written. */
  written(): string[] {
    return [...this.own.keys()]
  }

  /** The chunks as written: the same record when nothing was written, a chunk left with nothing in it dropped. */
  chunks(): Readonly<Record<string, K>> {
    if (!this.own.size) return this.kept
    const out: Record<string, K> = { ...this.kept }
    for (const [key, part] of this.own) {
      let any = false
      for (let i = 0; i < part.length && !any; i++) any = !this.parts.same(part[i], this.parts.empty)
      if (any) out[key] = part
      else delete out[key]
    }
    return out
  }
}

/** A `ChunkGrid` over chunks kept in one storage shape; `holds(key)` says which chunks are held (every one when not given). */
export class SparseGrid<T, P extends WritablePart<T>> implements ChunkGrid<T> {
  constructor(
    readonly cut: ChunkCut,
    private readonly parts: ChunkParts<T, P>,
    readonly chunks: Readonly<Record<string, ArrayLike<T>>>,
    private readonly holds: (key: string) => boolean = () => true
  ) {}

  get empty(): T {
    return this.parts.empty
  }

  at(column: number, row: number): T {
    const at = this.cut.place(column, row)
    const part = at ? this.chunks[at.key] : undefined
    return (part ? part[at!.index] : undefined) ?? this.parts.empty
  }

  held(column: number, row: number): boolean {
    const at = this.cut.place(column, row)
    return !!at && this.holds(at.key)
  }

  has(key: string): boolean {
    return this.chunks[key] !== undefined
  }

  chunk(key: string): ArrayLike<T> | null {
    return this.chunks[key] ?? null
  }

  keys(): string[] {
    return Object.keys(this.chunks)
  }

  set(column: number, row: number, value: T): ChunkGrid<T> {
    const at = this.cut.place(column, row)
    return at ? this.edit([at.key], (cells) => cells.set(column, row, value)) : this
  }

  edit(keys: readonly string[], write: (cells: ChunkEdit<T>) => void): ChunkGrid<T> {
    const missing = keys.filter((key) => !this.holds(key))
    if (missing.length) throw new GridChunksNotHeld(missing)
    const writer = new ChunkWriter(this.cut, this.parts, this.chunks, new Set(keys))
    write(writer)
    return writer.written().length ? new SparseGrid(this.cut, this.parts, writer.chunks(), this.holds) : this
  }
}
