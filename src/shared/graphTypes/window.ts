import { cutField, grownArea, wholeArea } from 'agent_map_gen'
import { nodeInputs, type AreaReading, type GraphDoc, type GraphNodeIO, type GraphNodeSpec, type GridArea } from './graph'
import { blankMap, resampleMap } from './map'
import { cropMap, pasteMap } from './mapArea'
import { nodeParams, splitPort } from './evaluate'
import { isGrid, type Comp, type GraphValue, type Grid } from './values'

/** The part of a map graph's grid a node works out, as an area. */
export const partOfIo = (io: GraphNodeIO): GridArea => ({ column: io.column, row: io.row, columns: io.width, rows: io.height })

export { cutField, grownArea, wholeArea }

export const sameArea = (a: GridArea, b: GridArea): boolean => a.column === b.column && a.row === b.row && a.columns === b.columns && a.rows === b.rows

/** How a run over part of a grid works each node out (`planWindows`). */
export interface WindowPlan {
  /** How many cells past the part asked each node works out, by node id. */
  margins: Map<string, number>
  /** How many cells past the part asked the nodes after each node take from it (its margin less its own reach), by node id. */
  fed: Map<string, number>
  /** Nodes whose outputs are not laid over the grid (a stamp at its own size): they are worked out whole, and passed on as they are. */
  apart: Set<string>
}

/**
 * How a run over part of a grid works each node out. A node works out what the nodes it feeds work out, plus how far past
 * a cell it reads its own inputs (`reach`): its inputs then cover all it works out, and it gives its outputs over all of
 * that; the nodes after it take the part they work out. A node reading everything (an endless reach) works out all of
 * it, and so does every node before it. A node nothing reads works out the part asked, grown by its own reach. A node
 * whose outputs are not laid over the grid (`placed` false) is set apart.
 */
export function planWindows(doc: GraphDoc, nodes: { get(id: string): GraphNodeSpec<never> | undefined }): WindowPlan {
  const margins = new Map<string, number>()
  const fedBy = new Map<string, number>()
  const apart = new Set<string>()
  const busy = new Set<string>()
  const byId = new Map(doc.nodes.map((n) => [n.id, n]))
  const reaches = new Map<string, number>()
  /** Nodes that may work over a grid of its own (what is set apart, and what works on it): they work it out whole, so what feeds them is worked out whole too. */
  const owning = new Set<string>()
  const mapPorts = new Map<string, Set<string>>()
  for (const node of doc.nodes) {
    const def = nodes.get(node.kind)
    if (!def) continue
    const set = nodeParams(def, node.params)
    const specs = nodeInputs(def, set)
    const first = specs[0]?.id ?? ''
    mapPorts.set(node.id, new Set(specs.filter((s) => s.type.type === 'map').map((s) => s.id)))
    const wired = (port: string) => doc.edges.some((e) => e.toNodeId === node.id && splitPort(e.toPort ?? first)[0] === port)
    reaches.set(node.id, Math.max(0, Math.ceil(def.reach?.(set, wired) ?? 0)))
    if (def.placed?.(set, wired) === false) apart.add(node.id)
  }
  for (const id of apart) owning.add(id)
  for (let grew = true; grew; ) {
    grew = false
    for (const node of doc.nodes) {
      if (owning.has(node.id)) continue
      const wires = doc.edges.filter((e) => e.toNodeId === node.id)
      const ports = mapPorts.get(node.id)
      // The first Map wired in says which grid it works over; with none, anything wired in may.
      const lead = [...(ports ?? [])].map((port) => wires.find((e) => (e.toPort ?? port) === port)).find((e) => e)
      if (!(lead ? [lead] : wires).some((e) => owning.has(e.fromNodeId))) continue
      owning.add(node.id)
      reaches.set(node.id, Infinity)
      grew = true
    }
  }
  const marginOf = (id: string): number => {
    const known = margins.get(id)
    if (known !== undefined) return known
    if (busy.has(id)) return 0
    busy.add(id)
    let fed = 0
    for (const edge of doc.edges) if (edge.fromNodeId === id && byId.has(edge.toNodeId)) fed = Math.max(fed, marginOf(edge.toNodeId))
    busy.delete(id)
    fedBy.set(id, fed)
    const margin = fed + (reaches.get(id) ?? 0)
    margins.set(id, margin)
    return margin
  }
  for (const n of doc.nodes) marginOf(n.id)
  return { margins, fed: fedBy, apart }
}

/** A lane laid over `from`, as it lies over `to` (inside it); a lane of another size (a node's own Size) is kept as it is. */
export function cutComp(comp: Comp, from: GridArea, to: GridArea): Comp {
  if (!isGrid(comp) || comp.width !== from.columns || comp.height !== from.rows) return comp
  return { width: to.columns, height: to.rows, values: cutField(comp.values, from, to) }
}

/**
 * A node's io laid over another area of the grid, its inputs as read there: for a node working its part out over a wider
 * area (then cutting it back).
 */
export function ioOver(io: GraphNodeIO, area: GridArea, reading: AreaReading): GraphNodeIO {
  return {
    ...io,
    input: (id) => reading.input(id),
    width: area.columns,
    height: area.rows,
    column: area.column,
    row: area.row,
    asked: partOfIo(io),
    area: (width, height) => (width === io.extent.width && height === io.extent.height ? area : wholeArea(width, height))
  }
}

/** The size of the grid a value is laid over; null for one the same everywhere. */
export function gridSizeOf(value: GraphValue): { width: number; height: number } | null {
  if (value.kind === 'map') return { width: value.map.width, height: value.map.height }
  const comps = value.kind === 'number' ? value.lanes : value.kind === 'tile' ? [value.code] : value.kind === 'biome' ? [value.id, value.main] : []
  const grid = comps.find(isGrid)
  return grid ? { width: grid.width, height: grid.height } : null
}

/** The full (unscaled) size of the first grid in a value when a Draft run scaled it down; null otherwise. */
export function gridFullOf(value: GraphValue): { width: number; height: number } | null {
  const comps = value.kind === 'number' ? value.lanes : value.kind === 'tile' ? [value.code] : value.kind === 'biome' ? [value.id, value.main] : []
  return comps.find((c): c is Grid => isGrid(c) && Boolean(c.full))?.full ?? null
}

/** Where two areas of the grid overlap; null when they don't. */
export function sharedArea(a: GridArea, b: GridArea): GridArea | null {
  const column = Math.max(a.column, b.column)
  const row = Math.max(a.row, b.row)
  const columns = Math.min(a.column + a.columns, b.column + b.columns) - column
  const rows = Math.min(a.row + a.rows, b.row + b.rows) - row
  return columns > 0 && rows > 0 ? { column, row, columns, rows } : null
}

/**
 * A value a node gave over the part `from` of the grid, as a node working out the part `to` (inside `from`) takes it:
 * every lane, Tile, Biome and Map laid over `from` cut to `to`. Values not laid over the grid pass as they are.
 */
export function cutValue(value: GraphValue, from: GridArea, to: GridArea): GraphValue {
  if (sameArea(from, to)) return value
  if (value.kind === 'number') return { ...value, lanes: value.lanes.map((lane) => cutComp(lane, from, to)) }
  if (value.kind === 'tile') return { ...value, code: cutComp(value.code, from, to) }
  if (value.kind === 'biome') return { ...value, id: cutComp(value.id, from, to), main: cutComp(value.main, from, to) }
  if (value.kind === 'map' && value.map.width === from.columns && value.map.height === from.rows) {
    return { kind: 'map', map: cropMap(value.map, to.column - from.column, to.row - from.row, to.columns, to.rows) }
  }
  return value
}

/**
 * A value laid over a grid of its own (`own`, its top-left on the map's top-left cell), as it lies over the part `to` of
 * the map: cells of `to` past its edge hold nothing (0, Empty, no Biome or shape). Values not laid over it pass as they are.
 */
export function laidOverPart(value: GraphValue, own: { width: number; height: number }, to: GridArea): GraphValue {
  const from = new Int32Array(to.columns * to.rows).fill(-1)
  const both = sharedArea(wholeArea(own.width, own.height), to)
  if (both) {
    for (let r = both.row; r < both.row + both.rows; r++) {
      for (let c = both.column; c < both.column + both.columns; c++) from[(r - to.row) * to.columns + c - to.column] = r * own.width + c
    }
  }
  const laid = (comp: Comp): Comp =>
    !isGrid(comp) || comp.width !== own.width || comp.height !== own.height
      ? comp
      : { width: to.columns, height: to.rows, values: Float32Array.from(from, (cell) => (cell < 0 ? 0 : comp.values[cell])) }
  if (value.kind === 'number') return { ...value, lanes: value.lanes.map(laid) }
  if (value.kind === 'tile') return { ...value, code: laid(value.code) }
  if (value.kind === 'biome') return { ...value, id: laid(value.id), main: laid(value.main) }
  if (value.kind === 'map' && value.map.width === own.width && value.map.height === own.height) return { kind: 'map', map: resampleMap(value.map, from, to.columns, to.rows) }
  return value
}

/** A lane laid over `from`, laid over `to` (around it): cells of `to` outside `from` are 0. */
function padComp(comp: Comp, from: GridArea, to: GridArea): Comp {
  if (!isGrid(comp) || comp.width !== from.columns || comp.height !== from.rows) return comp
  const values = new Float32Array(to.columns * to.rows)
  const dx = from.column - to.column
  const dy = from.row - to.row
  for (let y = 0; y < from.rows; y++) values.set(comp.values.subarray(y * comp.width, (y + 1) * comp.width), (y + dy) * to.columns + dx)
  return { width: to.columns, height: to.rows, values }
}

/**
 * A value laid over the part `from` of the grid, laid over the part `to` around it (`cutValue` the other way): cells of
 * `to` outside `from` hold nothing (0, Empty, no Biome or shape). Values not laid over the grid pass as they are.
 */
export function padValue(value: GraphValue, from: GridArea, to: GridArea): GraphValue {
  if (sameArea(from, to)) return value
  if (value.kind === 'number') return { ...value, lanes: value.lanes.map((lane) => padComp(lane, from, to)) }
  if (value.kind === 'tile') return { ...value, code: padComp(value.code, from, to) }
  if (value.kind === 'biome') return { ...value, id: padComp(value.id, from, to), main: padComp(value.main, from, to) }
  if (value.kind === 'map' && value.map.width === from.columns && value.map.height === from.rows) {
    const blank = blankMap(to.columns, to.rows, value.map.seed)
    const map = pasteMap({ ...blank, primary: value.map.primary, primaryCollection: value.map.primaryCollection, attachments: value.map.attachments }, value.map, from.column - to.column, from.row - to.row, () => true)
    return { kind: 'map', map }
  }
  return value
}
