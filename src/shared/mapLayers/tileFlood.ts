import { areaHolds } from './area'
import { COLLISION_CHUNK, chunkKeyAt, chunkSlot, tileNumber, tileOf } from './chunk'
import type { TileArea } from './collision'
import type { WorkHandle } from '../work'

const SIZE = COLLISION_CHUNK * COLLISION_CHUNK

/** The bounds of the most chunks one fill may load (the `fillChunkLimit` setting). */
export const FILL_CHUNKS_MIN = 1
export const FILL_CHUNKS_MAX = 256
export const FILL_CHUNKS_DEFAULT = 4

/** Where a flood stopped growing: the chunks it reached and couldn't read, and whether it ran out of chunks it may hold. */
export interface FloodStop {
  /** The chunks (`"<column>,<row>"`) it reached but couldn't read. */
  waiting: string[]
  /** It reached as many chunks as it may hold, with more past them. */
  stopped: boolean
}

/**
 * A 4-connected flood over a grid of tiles from one tile, through the tiles `joins` lets in: it marks what it visits
 * per chunk (a chunk's marks are made when it is first reached) and holds only the tiles it fills, so it costs
 * what it fills and never the grid's size. A tile in a chunk `loaded` says can't be read waits there, so the flood
 * can go on once that chunk is (`resume`).
 */
export class TileFlood {
  /** The tiles filled so far (`tileNumber`). */
  readonly tiles: number[] = []
  private readonly marks = new Map<string, Uint8Array>()
  private readonly queue: number[] = []
  private readonly waits = new Map<string, number[]>()

  constructor(
    /** The tiles it may fill. */
    readonly area: TileArea,
    column: number,
    row: number,
    /** Whether a tile belongs to the fill (asked only of tiles that can be read). */
    private readonly joins: (column: number, row: number) => boolean,
    /** Whether a tile can be read now. */
    private readonly loaded: (column: number, row: number) => boolean
  ) {
    this.reach(column, row)
    this.run()
  }

  /** The chunks the flood reached and couldn't read. */
  get waiting(): string[] {
    return [...this.waits.keys()]
  }

  /** Goes on into these chunks (now readable) from where it reached them. */
  resume(keys: readonly string[]): void {
    for (const key of keys) {
      const tiles = this.waits.get(key)
      if (!tiles) continue
      this.waits.delete(key)
      for (const tile of tiles) this.unmark(tile)
      for (const tile of tiles) this.reach(...tileOf(tile))
    }
    this.run()
  }

  /**
   * Grows into the chunks it waits on, holding them (`hold` is given every chunk held for it so far) up to `most`
   * chunks, then stops; says where. Reported on `work`: chunks held of `most`, the tiles filled, and where it stopped.
   */
  async grow(hold: (keys: readonly string[]) => Promise<void>, most: number, work: WorkHandle | null = null): Promise<FloodStop> {
    const held = new Set<string>()
    work?.total(most)
    while (this.waits.size) {
      const next = this.waiting.filter((key) => !held.has(key)).slice(0, Math.max(0, most - held.size))
      if (!next.length) {
        work?.phase(`Stopped at its reach: ${this.waits.size} more chunks lie past it`)
        return { waiting: this.waiting, stopped: true }
      }
      for (const key of next) held.add(key)
      await hold([...held])
      this.resume(next)
      work?.step(next.length)
      work?.phase(`${this.tiles.length} tiles`)
    }
    return { waiting: [], stopped: false }
  }

  /** Marks a tile visited; false when it already was. */
  private mark(column: number, row: number): boolean {
    const key = chunkKeyAt(column, row)
    const marks = this.marks.get(key) ?? this.marks.set(key, new Uint8Array(SIZE)).get(key)!
    const slot = chunkSlot(column, row)
    if (marks[slot]) return false
    marks[slot] = 1
    return true
  }

  private unmark(tile: number): void {
    const [column, row] = tileOf(tile)
    const marks = this.marks.get(chunkKeyAt(column, row))
    if (marks) marks[chunkSlot(column, row)] = 0
  }

  private reach(column: number, row: number): void {
    if (!areaHolds(this.area, column, row) || !this.mark(column, row)) return
    const tile = tileNumber(column, row)
    if (!this.loaded(column, row)) {
      const key = chunkKeyAt(column, row)
      ;(this.waits.get(key) ?? this.waits.set(key, []).get(key)!).push(tile)
      return
    }
    if (!this.joins(column, row)) return
    this.tiles.push(tile)
    this.queue.push(tile)
  }

  private run(): void {
    while (this.queue.length) {
      const [column, row] = tileOf(this.queue.pop() as number)
      this.reach(column - 1, row)
      this.reach(column + 1, row)
      this.reach(column, row - 1)
      this.reach(column, row + 1)
    }
  }
}
