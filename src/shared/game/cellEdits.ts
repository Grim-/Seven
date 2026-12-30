import { formHas, type Point } from '../shapes'
import { COLLISION_CHUNK } from '../mapLayers/chunk'
import { Boundary, area, cross, outlinesWithHoles, shareCorners, snap, vertex } from './cellRings'
import { newCellId, type MapCell, type MapSubdivision } from './geography'
import type { TerrainDomain } from './mapTerrain'
import { clipPlane } from './voronoi'
import { CellGrid } from './cells/CellGrid'
import { chunkCells, packChunk } from './cells/cellChunk'
import { chunksTouching, requireChunkOf } from './cells/chunks'

/** What a cell edit did: the cells afterwards, and which cells it removed, made and reshaped. Every other cell is untouched. */
export interface CellEdit {
  subdivision: MapSubdivision
  removed: string[]
  made: string[]
  changed: string[]
  /** The made cells take over what was on the cells they replace; false when that goes with them (land cut away). */
  keepsOwners: boolean
  /** The cell each made cell takes over from, when they differ (several cells split at once, land remade); one left out takes over from none. */
  parentOf?: Readonly<Record<string, string>>
}

function cellOf(grid: MapSubdivision, id: string): MapCell {
  const cell = CellGrid.from(grid).find(id)
  if (!cell) throw new Error(`There is no cell "${id}".`)
  return cell
}

/** A point inside the outline (and outside its holes), for the cell's label. */
export function insidePoint(outline: Point[], holes: Point[][]): Point {
  const inside = (p: Point) => formHas({ kind: 'outline', points: outline }, p) && !holes.some(h => formHas({ kind: 'outline', points: h }, p))
  const sum = area(outline)
  const centre = outline.reduce((c, p, i) => {
    const q = outline[(i + 1) % outline.length]
    const f = p.x * q.y - q.x * p.y
    return { x: c.x + (p.x + q.x) * f, y: c.y + (p.y + q.y) * f }
  }, { x: 0, y: 0 })
  const centroid = { x: centre.x / (3 * sum), y: centre.y / (3 * sum) }
  if (inside(centroid)) return centroid
  for (let i = 0; i < outline.length; i++) {
    const a = outline[i]
    const b = outline[(i + 1) % outline.length]
    const c = outline[(i + 2) % outline.length]
    const p = { x: (a.x + b.x + c.x) / 3, y: (a.y + b.y + c.y) / 3 }
    if (inside(p)) return p
  }
  return outline[0]
}

function newCells(rings: Point[][], domain: TerrainDomain): MapCell[] {
  return outlinesWithHoles(rings).map(({ outline, holes }) => ({
    id: newCellId(domain),
    site: insidePoint(outline, holes),
    domain,
    outline,
    holes
  }))
}

function ringsOf(cell: MapCell): Point[][] {
  return [cell.outline, ...cell.holes]
}

/**
 * The cells with `removed` gone, `made` added and `changed` reshaped; only the chunks they are in change. Refused when a
 * made or reshaped cell would cross a chunk line.
 */
function replaced(grid: MapSubdivision, removed: string[], made: MapCell[], changed: MapCell[] = []): CellEdit {
  const reader = CellGrid.from(grid)
  const touched = new Map<string, MapCell[]>()
  const touch = (key: string) => {
    let list = touched.get(key)
    if (!list) touched.set(key, (list = [...reader.inChunk(key)]))
    return list
  }
  const placeOf = (cell: MapCell) => requireChunkOf(grid.parameters, cell)
  for (const id of removed) {
    const key = reader.chunkOf(id)
    if (key !== null) touch(key).splice(touch(key).findIndex(c => c.id === id), 1)
  }
  for (const cell of changed) {
    const key = reader.chunkOf(cell.id)
    if (key === null) throw new Error(`There is no cell "${cell.id}".`)
    if (placeOf(cell) !== key) throw new Error(`A cell can't move out of its chunk (the map's lines every ${COLLISION_CHUNK} tiles).`)
    const list = touch(key)
    list[list.findIndex(c => c.id === cell.id)] = cell
  }
  for (const cell of made) touch(placeOf(cell)).push(cell)
  const chunks = { ...grid.chunks }
  for (const [key, list] of touched) {
    if (list.length) chunks[key] = packChunk(list)
    else delete chunks[key]
  }
  return { subdivision: { ...grid, chunks }, removed, made: made.map(c => c.id), changed: changed.map(c => c.id), keepsOwners: true }
}

/**
 * Remakes cells from `fresh`, newly made cells for the map as it is now (its terrain included). With no `only`, every
 * cell is replaced by `fresh`. With chunks, the cells of those chunks are replaced by fresh's cells there; every other
 * cell keeps its id. A new cell takes over what was on the cell that covered its spot.
 */
export function regenerateCells(grid: MapSubdivision, fresh: MapSubdivision, only?: readonly string[]): CellEdit {
  const before = CellGrid.from(grid)
  const after = CellGrid.from(fresh)
  const parents = (made: readonly MapCell[]): Record<string, string> =>
    Object.fromEntries(made.flatMap((cell) => {
      const was = before.at(cell.site)
      return was ? [[cell.id, was.id]] : []
    }))
  if (!only) return { subdivision: fresh, removed: [...before.ids()], made: [...after.ids()], changed: [], keepsOwners: true, parentOf: parents(after.all()) }
  const { chunkWidth, chunkHeight } = grid.parameters
  if (fresh.parameters.chunkWidth !== chunkWidth || fresh.parameters.chunkHeight !== chunkHeight) {
    throw new Error("The map's tile size changed since its cells were made: regenerate the whole map.")
  }
  const chunks = { ...grid.chunks }
  for (const key of only) {
    if (fresh.chunks[key]?.cells.length) chunks[key] = fresh.chunks[key]
    else delete chunks[key]
  }
  // The cell index buckets by the finer of the two sizes, so small new cells are found quickly.
  const spacing = Math.min(grid.parameters.spacing, fresh.parameters.spacing)
  const made = only.flatMap(key => after.inChunk(key))
  return {
    subdivision: { ...grid, parameters: { ...grid.parameters, spacing }, chunks },
    removed: only.flatMap(key => before.inChunk(key).map(c => c.id)),
    made: made.map(c => c.id),
    changed: [],
    keepsOwners: true,
    parentOf: parents(made)
  }
}

/**
 * Cells made where there were none (`made`), in place of the cells `removed` there; whatever was on those goes with them.
 * The cells left beside them keep their ids and their shape, given the corners the new ones have on their border
 * (`cornered`), so the two still meet edge to edge.
 */
export function filledCells(grid: MapSubdivision, removed: string[], made: MapCell[], cornered: MapCell[]): CellEdit {
  return { ...replaced(grid, removed, made, cornered), keepsOwners: false }
}

/** Cuts a cell in two (or more, where the line crosses it more than once) along the line through `a` and `b`. */
export function splitCell(grid: MapSubdivision, id: string, a: Point, b: Point): CellEdit {
  if (a.x === b.x && a.y === b.y) throw new Error('A split needs two different points.')
  const cell = cellOf(grid, id)
  const side = (sign: number) => (p: Point) => sign * cross(a, b, p)
  const pieces = [1, -1].flatMap(sign => {
    const boundary = new Boundary()
    for (const ring of shareCorners(ringsOf(cell).map(r => clipPlane(r, side(sign))).filter(r => r.length >= 3))) boundary.addRing(ring)
    return newCells(boundary.rings(), cell.domain)
  })
  if (pieces.length < 2) throw new Error('That line does not cross the cell.')
  return replaced(grid, [id], pieces)
}

/** Joins touching cells of the same terrain into one cell. */
export function mergeCells(grid: MapSubdivision, ids: string[]): CellEdit {
  const unique = [...new Set(ids)]
  if (unique.length < 2) throw new Error('Pick at least two cells to merge.')
  const cells = unique.map(id => cellOf(grid, id))
  const domain = cells[0].domain
  if (cells.some(c => c.domain !== domain)) throw new Error('Land and water cells cannot be merged into one cell.')
  const boundary = new Boundary()
  for (const ring of shareCorners(cells.flatMap(ringsOf))) boundary.addRing(ring)
  const made = newCells(boundary.rings(), domain)
  if (made.length !== 1) throw new Error('Those cells do not all touch, so they cannot become one cell.')
  return replaced(grid, unique, made)
}

function segmentsCross(p: Point, q: Point, r: Point, s: Point): boolean {
  const d1 = cross(r, s, p)
  const d2 = cross(r, s, q)
  const d3 = cross(p, q, r)
  const d4 = cross(p, q, s)
  return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))
}

function edges(ring: Point[]): [Point, Point][] {
  return ring.map((p, i) => [p, ring[(i + 1) % ring.length]])
}

/**
 * Moves a corner of the border between cells from `from` to `to`; every cell with that corner is reshaped and keeps
 * its id. Refused if any cell would fold over itself or over another cell, or leave its chunk.
 */
export function moveBorderPoint(grid: MapSubdivision, from: Point, to: Point): CellEdit {
  const key = vertex({ x: snap(from.x), y: snap(from.y) })
  const target = { x: snap(to.x), y: snap(to.y) }
  // Cells fill their chunk to its lines: a corner pulled off one would leave a gap no cell covers.
  const { chunkWidth, chunkHeight } = grid.parameters
  if ((snap(from.x) % chunkWidth === 0 && target.x !== snap(from.x)) || (snap(from.y) % chunkHeight === 0 && target.y !== snap(from.y))) {
    throw new Error(`A corner on one of the map's lines (every ${COLLISION_CHUNK} tiles) can only slide along it.`)
  }
  const pad = Math.hypot(target.x - from.x, target.y - from.y)
  const box = { left: Math.min(from.x, target.x) - pad, top: Math.min(from.y, target.y) - pad, right: Math.max(from.x, target.x) + pad, bottom: Math.max(from.y, target.y) + pad }
  const reaches = (c: MapCell) => {
    const xs = c.outline.map(p => p.x)
    const ys = c.outline.map(p => p.y)
    return Math.min(...xs) <= box.right && Math.max(...xs) >= box.left && Math.min(...ys) <= box.bottom && Math.max(...ys) >= box.top
  }
  const near = chunksTouching(grid.parameters, { x: box.left, y: box.top, w: box.right - box.left, h: box.bottom - box.top })
    .flatMap(key => chunkCells(grid, key))
    .filter(reaches)
  const shared = shareCorners([...near.flatMap(ringsOf), [{ x: snap(from.x), y: snap(from.y) }]])
  let at = 0
  const local = near.map(c => {
    const [outline, ...holes] = shared.slice(at, (at += 1 + c.holes.length))
    return { ...c, outline, holes }
  })
  const hasCorner = (c: MapCell) => ringsOf(c).some(r => r.some(p => vertex(p) === key))
  const move = (ring: Point[]) => ring.map(p => (vertex(p) === key ? target : p))
  const changed = local.filter(hasCorner).map(c => ({ ...c, outline: move(c.outline), holes: c.holes.map(move) }))
  if (!changed.length) throw new Error('No cell border has a corner there.')
  const others = local.filter(c => !hasCorner(c))
  for (const cell of changed) {
    if (area(cell.outline) <= 0 || cell.holes.some(h => area(h) >= 0)) throw new Error('That would turn a cell inside out.')
    const own = ringsOf(cell).flatMap(edges)
    for (let i = 0; i < own.length; i++) {
      for (let j = i + 1; j < own.length; j++) {
        if (segmentsCross(own[i][0], own[i][1], own[j][0], own[j][1])) throw new Error('That would fold a cell over itself.')
      }
    }
    for (const other of [...changed, ...others]) {
      if (other.id === cell.id) continue
      const theirs = ringsOf(other).flatMap(edges)
      for (const [p, q] of own) {
        if (vertex(p) !== key && vertex(q) !== key) continue
        if (theirs.some(([r, s]) => segmentsCross(p, q, r, s))) throw new Error('That would push a cell over another cell.')
      }
    }
  }
  return replaced(grid, [], [], changed.map(c => ({ ...c, site: insidePoint(c.outline, c.holes) })))
}

/** Which cells an edit replaced, and whether the made cells take over what was on them. */
export type CellChange = Pick<CellEdit, 'removed' | 'made' | 'keepsOwners' | 'parentOf'>

/**
 * Who owns the cells after an edit (a world's regions, or anything else keyed by cell id): made cells take the owner
 * of their own `parentOf` cell when the edit says them, else of the first removed cell that had one, in the order the
 * edit was asked for (the split cell, the first merged cell); removed cells drop out; reshaped and untouched cells keep
 * theirs.
 */
export function carryOwners(owners: Readonly<Record<string, string>>, edit: CellChange): Record<string, string> {
  const next: Record<string, string> = { ...owners }
  if (edit.keepsOwners) {
    const inherited = edit.removed.map(id => owners[id]).find(Boolean)
    for (const id of edit.made) {
      const owner = edit.parentOf ? owners[edit.parentOf[id]] : inherited
      if (owner) next[id] = owner
    }
  }
  for (const id of edit.removed) delete next[id]
  return next
}
