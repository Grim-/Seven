import type { Point } from '../../shapes'
import type { MapLayer, MapSpace } from '../../maps'
import { collisionLayersIn } from '../../mapLayers/collision'
import type { MapCell, MapSubdivision } from '../geography'
import type { TerrainDomain } from '../mapTerrain'
import { CellGrid, type CellArea } from './CellGrid'

export type { CellArea } from './CellGrid'

/** Data a system attaches to cells, by cell id (a world's regions: `WorldMapUse.cellRegions`). */
export type CellData<T> = Readonly<Record<string, T>>

/** One complete map's cells, and where its top-left sits on the map. */
interface CellPart {
  /** The complete map (map layer) they belong to; null for cells read on their own. */
  layer: string | null
  origin: Point
  grid: CellGrid
  /** Its cells moved onto the map, made the first time each is read. */
  placed: WeakMap<MapCell, MapCell>
}

const readers = new WeakMap<readonly MapLayer[], MapCells>()
/** Readers by the cells of their first complete map: a map whose layers changed but not their cells (a chunk read) gets the same one. */
const byCells = new WeakMap<MapSubdivision, MapCells[]>()
const loose = new WeakMap<MapSubdivision, MapCells>()

/**
 * How everything reads a map's cells, in map pixels: the cell at a point, by id, in an area, a cell's neighbours,
 * area and terrain, where a line crosses cells, which complete map a cell is on, and the data systems attach to cells.
 * Each complete map (map layer) keeps its own cells, in its own pixels; this reads them all as one, the topmost
 * complete map deciding where they overlap.
 */
export class MapCells {
  private flat: MapCell[] | null = null
  private byId: Map<string, { cell: MapCell; part: CellPart }> | null = null

  private static readonly none = new MapCells([])

  private constructor(private readonly parts: readonly CellPart[]) {}

  /** The reader of one space's cells; a space with none has an empty one. */
  static of(map: Pick<MapSpace, 'layers' | 'space'>): MapCells {
    const known = readers.get(map.layers)
    if (known) return known
    const held = collisionLayersIn(map.layers).flatMap((layer) => (layer.cells ? [{ layer: layer.id, origin: layer.offset, cells: layer.cells }] : []))
    const first = held[0]?.cells
    const same = first ? byCells.get(first)?.find((r) => r.holds(held)) : MapCells.none
    const made = same ?? new MapCells(held.map((h) => ({ layer: h.layer, origin: h.origin, grid: CellGrid.from(h.cells), placed: new WeakMap() })))
    if (first && !same) byCells.set(first, [...(byCells.get(first) ?? []), made])
    readers.set(map.layers, made)
    return made
  }

  /** Whether it reads just these cells, each complete map's at its origin. */
  private holds(held: readonly { layer: string; origin: Point; cells: MapSubdivision }[]): boolean {
    return (
      held.length === this.parts.length &&
      held.every((h, i) => {
        const p = this.parts[i]
        return p.layer === h.layer && p.origin.x === h.origin.x && p.origin.y === h.origin.y && p.grid === CellGrid.from(h.cells)
      })
    )
  }

  /** The reader of one set of cells, read where they are. */
  static from(grid: MapSubdivision | null): MapCells {
    if (!grid) return MapCells.none
    const known = loose.get(grid)
    if (known) return known
    const made = new MapCells([{ layer: null, origin: { x: 0, y: 0 }, grid: CellGrid.from(grid), placed: new WeakMap() }])
    loose.set(grid, made)
    return made
  }

  /** Whether the map has any cells. */
  get any(): boolean {
    return this.count > 0
  }

  get count(): number {
    return this.all().length
  }

  /** The smallest size its cells were made at, in map pixels (1 with no cells). */
  get spacing(): number {
    return this.parts.length ? Math.min(...this.parts.map((p) => p.grid.spacing)) : 1
  }

  all(): readonly MapCell[] {
    if (!this.flat) this.flat = this.parts.flatMap((part) => part.grid.all().map((cell) => placed(part, cell)))
    return this.flat
  }

  ids(): Set<string> {
    return new Set(this.all().map((c) => c.id))
  }

  find(id: string): MapCell | null {
    return this.located(id)?.cell ?? null
  }

  /** The complete map (map layer) a cell is on; null when it is not on this map, or was read on its own. */
  layerOf(id: string): string | null {
    return this.located(id)?.part.layer ?? null
  }

  /** The cell holding a point; where complete maps overlap, the topmost one's. */
  at(point: Point): MapCell | null {
    const hit = this.partAt(point)
    return hit && placed(hit.part, hit.cell)
  }

  /** The complete map (map layer) whose cell holds a point; null where none does. */
  layerAt(point: Point): string | null {
    return this.partAt(point)?.part.layer ?? null
  }

  /** The cells whose centre lies in an area. */
  inArea(within: CellArea): MapCell[] {
    return this.parts.flatMap((part) => part.grid.inArea({ ...within, x: within.x - part.origin.x, y: within.y - part.origin.y }).map((cell) => placed(part, cell)))
  }

  /** The cells sharing a stretch of border with a cell, on its own complete map. */
  neighbours(id: string): MapCell[] {
    const where = this.located(id)
    return where ? where.part.grid.neighbours(id).map((cell) => placed(where.part, cell)) : []
  }

  /** A cell's area in square map pixels, its holes left out. */
  areaOf(id: string): number {
    return this.located(id)?.part.grid.areaOf(id) ?? 0
  }

  terrainOf(id: string): TerrainDomain | null {
    return this.find(id)?.domain ?? null
  }

  /** The data attached to the cell holding a point, if any. */
  dataAt<T>(data: CellData<T> | undefined, point: Point): T | null {
    const cell = this.at(point)
    return (cell && data?.[cell.id]) ?? null
  }

  /** The cells a value is attached to. */
  withData<T>(data: CellData<T> | undefined, value: T): MapCell[] {
    return data ? this.all().filter((c) => data[c.id] === value) : []
  }

  /** The cell corner nearest a point, if one is within `within`. */
  corner(at: Point, within: number): Point | null {
    let best: Point | null = null
    let bestDistance = within
    for (const part of this.parts) {
      const found = part.grid.corner(local(part, at), within)
      if (!found) continue
      const p = { x: found.x + part.origin.x, y: found.y + part.origin.y }
      const distance = Math.hypot(p.x - at.x, p.y - at.y)
      if (distance <= bestDistance) {
        best = p
        bestDistance = distance
      }
    }
    return best
  }

  /** Nearest grabbable corner or border-edge point within `within` (prefers existing corners over edge projections). */
  borderPoint(at: Point, within: number): { point: Point; isCorner: boolean } | null {
    const existing = this.corner(at, within)
    if (existing) return { point: existing, isCorner: true }
    let best: { point: Point; isCorner: boolean } | null = null
    let bestDistance = within
    for (const part of this.parts) {
      const found = part.grid.borderPoint(local(part, at), within)
      if (!found) continue
      const p = { x: found.point.x + part.origin.x, y: found.point.y + part.origin.y }
      const distance = Math.hypot(p.x - at.x, p.y - at.y)
      if (distance <= bestDistance) {
        best = { point: p, isCorner: found.isCorner }
        bestDistance = distance
      }
    }
    return best
  }

  /** A line from `a` to `b` split where it crosses cell borders (holes and narrow pieces included): the points, in order. */
  crossings(a: Point, b: Point): Point[] {
    const cuts = new Set<number>()
    for (const part of this.parts) for (const t of part.grid.cutsAlong(local(part, a), local(part, b))) cuts.add(t)
    return [...cuts].sort((x, y) => x - y).map((t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }))
  }

  private partAt(point: Point): { part: CellPart; cell: MapCell } | null {
    for (let i = this.parts.length - 1; i >= 0; i--) {
      const part = this.parts[i]
      const cell = part.grid.at(local(part, point))
      if (cell) return { part, cell }
    }
    return null
  }

  private located(id: string): { cell: MapCell; part: CellPart } | null {
    if (!this.byId) {
      this.byId = new Map()
      for (const part of this.parts) for (const cell of part.grid.all()) this.byId.set(cell.id, { cell: placed(part, cell), part })
    }
    return this.byId.get(id) ?? null
  }
}

function local(part: CellPart, p: Point): Point {
  return { x: p.x - part.origin.x, y: p.y - part.origin.y }
}

/** A complete map's cell, where it sits on the map. */
function placed(part: CellPart, cell: MapCell): MapCell {
  const { x, y } = part.origin
  if (!x && !y) return cell
  const known = part.placed.get(cell)
  if (known) return known
  const move = (ring: Point[]) => ring.map((p) => ({ x: p.x + x, y: p.y + y }))
  const made = { ...cell, site: { x: cell.site.x + x, y: cell.site.y + y }, outline: move(cell.outline), holes: cell.holes.map(move) }
  part.placed.set(cell, made)
  return made
}
