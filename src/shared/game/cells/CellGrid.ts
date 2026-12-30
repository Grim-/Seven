import { formHas, type Point } from '../../shapes'
import type { MapCell, MapSubdivision } from '../geography'
import type { TerrainDomain } from '../mapTerrain'
import { area, vertex } from '../cellRings'
import { chunkKey } from '../../mapLayers/chunk'
import { chunkArea, chunkPlace, chunksTouching } from './chunks'
import { chunkCells } from './cellChunk'

/** An area, in pixels. */
export interface CellArea {
  x: number
  y: number
  w: number
  h: number
}

/** A cell's border edge lying on a chunk line: where on the line it runs. */
interface LineEdge {
  cell: MapCell
  /** The line's position (x for an upright line, y for a level one). */
  at: number
  from: number
  to: number
}

/** What is worked out for one chunk, the first time it is read. */
interface ChunkIndex {
  /** The chunk's cells by the spacing-sized squares their outlines reach into. */
  buckets: Map<string, MapCell[]>
  /** The chunk's cells by each border edge. */
  edges: Map<string, MapCell[]>
  /** Border edges on the chunk's upright and level lines. */
  upright: LineEdge[]
  level: LineEdge[]
}

const readers = new WeakMap<MapSubdivision, CellGrid>()
/** How far apart two things may be and still count as touching. */
const NEAR = 1e-6

/**
 * One complete map's cells, in its own pixels (from its top-left): the cell at a point, by id, in an area, a cell's
 * neighbours, area and terrain, and where a line crosses cells. Cells are kept by chunk; each chunk is indexed the
 * first time it is read, so lookups stay fast on any size. One reader per set of cells, kept while they are. What
 * reads a whole map's cells uses `MapCells`; cell edits work on this.
 */
export class CellGrid {
  private flat: MapCell[] | null = null
  private byId: Map<string, { cell: MapCell; chunk: string }> | null = null
  private indexed = new Map<string, ChunkIndex>()
  private read = new Set<string>()

  constructor(readonly grid: MapSubdivision | null) {}

  /** The reader of a set of cells. */
  static from(grid: MapSubdivision | null): CellGrid {
    if (!grid) return NO_CELLS
    const known = readers.get(grid)
    if (known) return known
    const made = new CellGrid(grid)
    readers.set(grid, made)
    return made
  }

  /** Whether the map has any cells. */
  get any(): boolean {
    return this.count > 0
  }

  get count(): number {
    return this.all().length
  }

  /** The size the cells were made at, in map pixels (1 with no cells). */
  get spacing(): number {
    return Math.max(1, this.grid?.parameters.spacing ?? 1)
  }

  all(): readonly MapCell[] {
    if (!this.flat) this.flat = this.chunks().flatMap((key) => this.inChunk(key))
    return this.flat
  }

  ids(): Set<string> {
    return new Set(this.all().map((c) => c.id))
  }

  /** The chunks holding cells. */
  chunks(): string[] {
    return this.grid ? Object.keys(this.grid.chunks) : []
  }

  /** The cells of one chunk. */
  inChunk(key: string): readonly MapCell[] {
    if (!this.grid?.chunks[key]) return []
    this.read.add(key)
    return chunkCells(this.grid, key)
  }

  /** How many chunks this reader has read so far: a chunk's cells are only made when something reads that chunk. */
  get chunksRead(): number {
    return this.read.size
  }

  find(id: string): MapCell | null {
    return this.located(id)?.cell ?? null
  }

  /** The chunk a cell is kept in. */
  chunkOf(id: string): string | null {
    return this.located(id)?.chunk ?? null
  }

  /** The cell holding a point. Shared borders belong to the touching cell with the smallest id. */
  at(point: Point): MapCell | null {
    const contains = (points: Point[]) => formHas({ kind: 'outline', points }, point)
    let hit: MapCell | null = null
    for (const cell of this.near(point.x, point.y)) {
      if (hit && hit.id < cell.id) continue
      if (onRing(cell.outline, point) || cell.holes.some((h) => onRing(h, point)) || (contains(cell.outline) && !cell.holes.some(contains))) hit = cell
    }
    return hit
  }

  /** The cells whose centre lies in an area. */
  inArea(within: CellArea): MapCell[] {
    if (!this.grid) return []
    return chunksTouching(this.grid.parameters, within)
      .flatMap((key) => this.inChunk(key))
      .filter((c) => c.site.x >= within.x && c.site.x <= within.x + within.w && c.site.y >= within.y && c.site.y <= within.y + within.h)
  }

  /** The cells sharing a stretch of border with a cell, its neighbours across chunk lines included. */
  neighbours(id: string): MapCell[] {
    const where = this.located(id)
    if (!where || !this.grid) return []
    const own = this.chunkIndex(where.chunk)
    const found = new Set<MapCell>()
    for (const ring of [where.cell.outline, ...where.cell.holes]) {
      ring.forEach((p, i) => {
        for (const other of own.edges.get(edgeKey(p, ring[(i + 1) % ring.length])) ?? []) if (other !== where.cell) found.add(other)
      })
    }
    const { column, row } = chunkPlace(where.chunk)
    const across = (key: string, mine: LineEdge[], theirs: (index: ChunkIndex) => LineEdge[]) => {
      if (!this.grid?.chunks[key]) return
      const lines = theirs(this.chunkIndex(key))
      for (const edge of mine) {
        if (edge.cell !== where.cell) continue
        for (const other of lines) if (Math.abs(other.at - edge.at) < NEAR && Math.min(edge.to, other.to) - Math.max(edge.from, other.from) > NEAR) found.add(other.cell)
      }
    }
    across(chunkKey(column - 1, row), own.upright, (i) => i.upright)
    across(chunkKey(column + 1, row), own.upright, (i) => i.upright)
    across(chunkKey(column, row - 1), own.level, (i) => i.level)
    across(chunkKey(column, row + 1), own.level, (i) => i.level)
    return [...found]
  }

  /** A cell's area in square map pixels, its holes left out. */
  areaOf(id: string): number {
    const cell = this.find(id)
    if (!cell) return 0
    return (Math.abs(area(cell.outline)) - cell.holes.reduce((sum, h) => sum + Math.abs(area(h)), 0)) / 2
  }

  terrainOf(id: string): TerrainDomain | null {
    return this.find(id)?.domain ?? null
  }

  /** The cell corner nearest a point, if one is within `within`. */
  corner(at: Point, within: number): Point | null {
    let best: Point | null = null
    let bestDistance = within
    for (const cell of this.around(at, within)) {
      for (const ring of [cell.outline, ...cell.holes]) {
        for (const p of ring) {
          const distance = Math.hypot(p.x - at.x, p.y - at.y)
          if (distance <= bestDistance) {
            best = p
            bestDistance = distance
          }
        }
      }
    }
    return best
  }

  /**
   * Nearest grabbable point on a cell border within `within`: prefers an existing corner vertex, falling back to the
   * closest projected point along a border segment (so dragging an edge inserts and pulls a new bend).
   */
  borderPoint(at: Point, within: number): { point: Point; isCorner: boolean } | null {
    const existing = this.corner(at, within)
    if (existing) return { point: existing, isCorner: true }
    let best: Point | null = null
    let bestDistance = within
    for (const cell of this.around(at, within)) {
      for (const ring of [cell.outline, ...cell.holes]) {
        for (let i = 0; i < ring.length; i++) {
          const p = ring[i]
          const q = ring[(i + 1) % ring.length]
          const dx = q.x - p.x
          const dy = q.y - p.y
          const len2 = dx * dx + dy * dy
          if (len2 < 1) continue
          const rawT = ((at.x - p.x) * dx + (at.y - p.y) * dy) / len2
          const t = Math.max(0.08, Math.min(0.92, rawT))
          const proj = { x: p.x + dx * t, y: p.y + dy * t }
          const distance = Math.hypot(proj.x - at.x, proj.y - at.y)
          if (distance <= bestDistance) {
            best = proj
            bestDistance = distance
          }
        }
      }
    }
    return best ? { point: best, isCorner: false } : null
  }

  /**
   * Where a line from `a` to `b` crosses cell borders (holes and narrow pieces included), as fractions of the way
   * along it, in order, 0 and 1 included; none with no cells.
   */
  cutsAlong(a: Point, b: Point): number[] {
    if (!this.grid) return []
    const dx = b.x - a.x
    const dy = b.y - a.y
    const length2 = dx * dx + dy * dy
    if (!length2) return [0]
    const spacing = this.spacing
    const candidates = new Set<MapCell>()
    const steps = Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / spacing)
    for (let i = 0; i < steps; i++) {
      const x = a.x + (dx * i) / steps
      const y = a.y + (dy * i) / steps
      for (let r = -1; r <= 1; r++) for (let c = -1; c <= 1; c++) for (const cell of this.near(x + c * spacing, y + r * spacing)) candidates.add(cell)
    }
    const cuts = new Set([0, 1])
    for (const cell of candidates) {
      for (const ring of [cell.outline, ...cell.holes]) {
        for (let i = 0; i < ring.length; i++) {
          const p = ring[i]
          const q = ring[(i + 1) % ring.length]
          const u = q.x - p.x
          const v = q.y - p.y
          const x = p.x - a.x
          const y = p.y - a.y
          const det = dx * v - dy * u
          const cross = x * dy - y * dx
          if (!det) {
            if (!cross) {
              const t = (x * dx + y * dy) / length2
              if (t > 0 && t < 1) cuts.add(t)
            }
            continue
          }
          const t = (x * v - y * u) / det
          const s = cross / det
          if (t > 0 && t < 1 && s >= 0 && s <= 1) cuts.add(t)
        }
      }
    }
    return [...cuts].sort((x, y) => x - y)
  }

  private located(id: string): { cell: MapCell; chunk: string } | null {
    if (!this.byId) {
      this.byId = new Map()
      for (const chunk of this.chunks()) for (const cell of this.inChunk(chunk)) this.byId.set(cell.id, { cell, chunk })
    }
    return this.byId.get(id) ?? null
  }

  /** The cells that may hold a point: those reaching into its spacing-sized square, in every chunk touching it. */
  private near(x: number, y: number): MapCell[] {
    if (!this.grid) return []
    const key = squareKey(Math.floor(x / this.spacing), Math.floor(y / this.spacing))
    return chunksTouching(this.grid.parameters, { x: x - NEAR, y: y - NEAR, w: 2 * NEAR, h: 2 * NEAR }).flatMap((chunk) => (this.grid?.chunks[chunk] ? (this.chunkIndex(chunk).buckets.get(key) ?? []) : []))
  }

  /** The cells reaching within `within` of a point. */
  private around(at: Point, within: number): Set<MapCell> {
    const out = new Set<MapCell>()
    const s = this.spacing
    for (let y = Math.floor((at.y - within) / s); y <= Math.floor((at.y + within) / s); y++) {
      for (let x = Math.floor((at.x - within) / s); x <= Math.floor((at.x + within) / s); x++) for (const cell of this.near(x * s + s / 2, y * s + s / 2)) out.add(cell)
    }
    return out
  }

  private chunkIndex(key: string): ChunkIndex {
    const known = this.indexed.get(key)
    if (known) return known
    const made: ChunkIndex = { buckets: new Map(), edges: new Map(), upright: [], level: [] }
    const spacing = this.spacing
    const box = this.grid ? chunkArea(this.grid.parameters, key) : { x: 0, y: 0, w: 0, h: 0 }
    const right = box.x + box.w
    const bottom = box.y + box.h
    for (const cell of this.inChunk(key)) {
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity
      for (const p of cell.outline) {
        x0 = Math.min(x0, p.x)
        y0 = Math.min(y0, p.y)
        x1 = Math.max(x1, p.x)
        y1 = Math.max(y1, p.y)
      }
      for (let y = Math.floor(y0 / spacing); y <= Math.floor(y1 / spacing); y++) {
        for (let x = Math.floor(x0 / spacing); x <= Math.floor(x1 / spacing); x++) {
          const square = squareKey(x, y)
          const list = made.buckets.get(square)
          if (list) list.push(cell)
          else made.buckets.set(square, [cell])
        }
      }
      for (const ring of [cell.outline, ...cell.holes]) {
        ring.forEach((p, i) => {
          const q = ring[(i + 1) % ring.length]
          const edge = edgeKey(p, q)
          const list = made.edges.get(edge)
          if (list) list.push(cell)
          else made.edges.set(edge, [cell])
          const upright = Math.abs(p.x - q.x) < NEAR && (Math.abs(p.x - box.x) < NEAR || Math.abs(p.x - right) < NEAR)
          const level = Math.abs(p.y - q.y) < NEAR && (Math.abs(p.y - box.y) < NEAR || Math.abs(p.y - bottom) < NEAR)
          if (upright) made.upright.push({ cell, at: p.x, from: Math.min(p.y, q.y), to: Math.max(p.y, q.y) })
          if (level) made.level.push({ cell, at: p.y, from: Math.min(p.x, q.x), to: Math.max(p.x, q.x) })
        })
      }
    }
    this.indexed.set(key, made)
    return made
  }
}

const NO_CELLS = new CellGrid(null)

function squareKey(x: number, y: number): string {
  return `${x},${y}`
}

function edgeKey(p: Point, q: Point): string {
  const a = vertex(p)
  const b = vertex(q)
  return a < b ? `${a}|${b}` : `${b}|${a}`
}

function onRing(points: Point[], p: Point): boolean {
  return points.some((a, i) => {
    const b = points[(i + 1) % points.length]
    if ((p.x - a.x) * (p.x - b.x) > 0 || (p.y - a.y) * (p.y - b.y) > 0) return false
    return (
      Math.abs((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x)) <=
      Number.EPSILON * Math.max(1, Math.abs(p.x), Math.abs(p.y)) * (Math.abs(b.x - a.x) + Math.abs(b.y - a.y))
    )
  })
}
