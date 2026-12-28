import type { Point, Size } from '@shared/shapes'
import { areaHolds } from '../../mapLayers/area'
import { COLLISION_CHUNK, chunkKey, chunkNumberAt, chunkOf, chunkPart, chunkSlot } from '../../mapLayers/chunk'
import type { TileArea } from '../../mapLayers/collision'

export type Cell = [number, number]

/** A tile's zone when its chunk is not held. */
export const NO_ZONE = -1

/** One held chunk of the grid: each tile's blocking, move cost and zone, row by row across the chunk. */
interface GridChunk {
  blocked: Uint8Array
  cost: Float32Array
  zone: Float64Array
}

const SIZE = COLLISION_CHUNK * COLLISION_CHUNK

/**
 * A map's walking grid, held one chunk at a time: which tiles are blocked, what each costs to step onto (1 is normal
 * ground), and the zone each belongs to, so routes can go across zones first. A tile whose chunk isn't held is not open.
 */
export class NavGrid {
  private readonly chunks = new Map<number, GridChunk>()
  /** A zone as stored on a tile → the joined zone it is part of. */
  rootOf: (zone: number) => number = (zone) => zone
  /** The joined zones a route between two zones crosses (null when none joins them); null when the grid has no zones to route by. */
  route: ((from: number, to: number) => Set<number> | null) | null = null
  /** The lowest move cost of any open ground, for estimating what is left of a route. */
  minCost = 1
  /** Holds a chunk that isn't held when a tile of it is read, if it can be worked out without reading anything; whether it did. */
  reach: ((chunk: number) => boolean) | null = null

  constructor(
    private covered: TileArea,
    readonly cell: Size
  ) {}

  /** The tiles that can be walked on: the space's area. */
  get area(): TileArea {
    return this.covered
  }

  /** Covers another area from now on (the map grew or was cut back); a held chunk whose tiles inside it changed must be filled again by whoever asks. */
  cover(area: TileArea): void {
    this.covered = area
  }

  /** The chunk (`chunkNumber`) a tile is in. */
  chunkAt(c: number, r: number): number {
    return chunkNumberAt(c, r)
  }

  /** The tiles of a chunk inside the grid; null when it lies outside. */
  chunkTiles(chunk: number): TileArea | null {
    return chunkPart(this.area, chunkKey(...chunkOf(chunk)))
  }

  /** A held chunk's tiles to fill, made empty (open, cost 1) when it wasn't held. */
  holdChunk(chunk: number): GridChunk {
    const held = this.chunks.get(chunk)
    if (held) return held
    const made = { blocked: new Uint8Array(SIZE), cost: new Float32Array(SIZE).fill(1), zone: new Float64Array(SIZE).fill(NO_ZONE) }
    this.chunks.set(chunk, made)
    return made
  }

  dropChunk(chunk: number): void {
    this.chunks.delete(chunk)
  }

  holds(chunk: number): boolean {
    return this.chunks.has(chunk)
  }

  /** The chunks held now. */
  heldChunks(): number[] {
    return [...this.chunks.keys()]
  }

  private at(c: number, r: number): { chunk: GridChunk; i: number } | null {
    if (!this.inside(c, r)) return null
    const id = this.chunkAt(c, r)
    const chunk = this.chunks.get(id) ?? (this.reach?.(id) ? this.chunks.get(id) : undefined)
    return chunk ? { chunk, i: chunkSlot(c, r) } : null
  }

  inside(c: number, r: number): boolean {
    return areaHolds(this.area, c, r)
  }

  /** Whether the tile's chunk is held. */
  held(c: number, r: number): boolean {
    return this.at(c, r) !== null
  }

  open(c: number, r: number): boolean {
    const at = this.at(c, r)
    return at !== null && at.chunk.blocked[at.i] === 0
  }

  block(c: number, r: number, blocked = true): void {
    const at = this.at(c, r)
    if (at) at.chunk.blocked[at.i] = blocked ? 1 : 0
  }

  costAt(c: number, r: number): number {
    const at = this.at(c, r)
    return at ? at.chunk.cost[at.i] : 1
  }

  /** The zone stored on a tile, before joining; `NO_ZONE` when its chunk isn't held. */
  storedZone(c: number, r: number): number {
    const at = this.at(c, r)
    return at ? at.chunk.zone[at.i] : NO_ZONE
  }

  /** The joined zone of a tile, `NO_ZONE` when its chunk isn't held. */
  zoneAt(c: number, r: number): number {
    return this.joined(this.storedZone(c, r))
  }

  /** A stored zone's joined zone, `NO_ZONE` kept as it is. */
  joined(zone: number): number {
    return zone === NO_ZONE ? NO_ZONE : this.rootOf(zone)
  }

  cellOf(p: Point): Cell {
    return [Math.floor(p.x / this.cell.w), Math.floor(p.y / this.cell.h)]
  }

  centre(c: number, r: number): Point {
    return { x: (c + 0.5) * this.cell.w, y: (r + 0.5) * this.cell.h }
  }

  nearestOpen(column: number, row: number): Cell | null {
    // A tile off the grid starts from the grid tile nearest it.
    const { area } = this
    const c = Math.max(area.column, Math.min(area.column + area.columns - 1, column))
    const r = Math.max(area.row, Math.min(area.row + area.rows - 1, row))
    if (this.open(c, r)) return [c, r]
    // Rings out only while they reach held tiles: a ring with none held has nothing open past it that can be read.
    for (let ring = 1; ; ring++) {
      let best: Cell | null = null
      let bestDistance = Infinity
      let anyHeld = false
      for (let dr = -ring; dr <= ring; dr++)
        for (let dc = -ring; dc <= ring; dc++) {
          if (Math.max(Math.abs(dc), Math.abs(dr)) !== ring) continue
          if (this.held(c + dc, r + dr)) anyHeld = true
          if (!this.open(c + dc, r + dr)) continue
          const d = Math.hypot(dc * this.cell.w, dr * this.cell.h)
          if (d < bestDistance) {
            bestDistance = d
            best = [c + dc, r + dr]
          }
        }
      if (best) return best
      if (!anyHeld) return null
    }
  }

  /** Whether a straight line from `a` to `b` crosses only open tiles, all costing what the first does. */
  clear(a: Point, b: Point): boolean {
    let [c, r] = this.cellOf(a)
    const [ec, er] = this.cellOf(b)
    if (!this.open(c, r)) return false
    const even = this.costAt(c, r)
    const open = (cc: number, rr: number) => this.open(cc, rr) && this.costAt(cc, rr) === even
    const dx = b.x - a.x
    const dy = b.y - a.y
    const sc = Math.sign(dx)
    const sr = Math.sign(dy)
    const stepX = dx ? this.cell.w / Math.abs(dx) : Infinity
    const stepY = dy ? this.cell.h / Math.abs(dy) : Infinity
    let tx = dx ? (sc > 0 ? (c + 1) * this.cell.w - a.x : a.x - c * this.cell.w) / Math.abs(dx) : Infinity
    let ty = dy ? (sr > 0 ? (r + 1) * this.cell.h - a.y : a.y - r * this.cell.h) / Math.abs(dy) : Infinity
    let left = Math.abs(ec - c) + Math.abs(er - r)
    while (left > 0 && (c !== ec || r !== er)) {
      if (Math.abs(tx - ty) < 1e-9) {
        if (!open(c + sc, r) || !open(c, r + sr)) return false
        c += sc
        r += sr
        tx += stepX
        ty += stepY
        left -= 2
      } else if (tx < ty) {
        c += sc
        tx += stepX
        left--
      } else {
        r += sr
        ty += stepY
        left--
      }
      if (!open(c, r)) return false
    }
    return true
  }
}
