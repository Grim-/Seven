import type { GraphEnv, GraphKind, GridSize, OwnGrid } from './evaluate'
import { compAt, type GraphValue } from './values'
import type { GraphNodeIO, GridArea } from './graph'
import { cutValue, gridFullOf, gridSizeOf, grownArea, laidOverPart, planWindows, sameArea, wholeArea, type WindowPlan } from './window'

/** What a map graph runs with: the grid its per-cell values are laid over, and an optional Draft max-side cap. */
export interface MapGraphEnv extends GraphEnv {
  /** The whole map's size (set by the graph's starting node once it runs). */
  width: number
  height: number
  /** When set, Map Root scales its target size proportionally to fit within `maxSide` tiles (Draft preview). */
  maxSide?: number
  /** The part of the map the run is asked for; left out, all of it. Each node works out only what that part needs. */
  window?: GridArea
  /** How each node is worked out over `window` (`planWindows`): set when the run starts. */
  plan?: WindowPlan
  /** The part of the map the node running now works out: set for each node as it runs. */
  part?: GridArea
  /** The node running now works over a grid of its own (what it is wired to has its own Size), `width` × `height`, whole. */
  own?: OwnGrid
  /**
   * For a graph that changes a map too big to give whole: that map read an area at a time (cells of it), in place of
   * `given`; `key` names it for the run cache.
   */
  givenReader?: { read(area: GridArea): Promise<GraphValue>; key: string }
}

/** Reads a map a graph that changes a map is given, an area at a time (`MapGraphEnv.givenReader`). */
export type GivenReader = NonNullable<MapGraphEnv['givenReader']>

/** A map a graph that changes a map is given, read an area at a time, and its size: the graph runs at that size. */
export interface GivenMap {
  reader: GivenReader
  width: number
  height: number
}

/** The part of the map a node works out: what the run is asked for, grown by the node's margin, kept to the map. */
function partOf(env: MapGraphEnv, nodeId: string): GridArea {
  return env.window ? grownArea(env.window, env.plan?.margins.get(nodeId) ?? 0, env.width, env.height) : wholeArea(env.width, env.height)
}

/** What a node's result over all of the map depends on of the env: the map's size, seed and draft cap, and the map it changes. */
const wholeKey = (env: MapGraphEnv) => `${env.width}x${env.height}|${env.seed}|${env.maxSide ?? 0}|${env.givenReader?.key ?? ''}`

/** The env of a node working over a grid of its own: all of it, whatever part of the map the run is asked for. */
const onOwnGrid = (env: MapGraphEnv, own: OwnGrid): MapGraphEnv => ({ ...env, width: own.width, height: own.height, own, window: undefined, plan: undefined, part: wholeArea(own.width, own.height) })

/** The input a node's own Size goes into, and the size it holds. */
export const SIZE_PORT = 'size'
const sizeAsked = (value: GraphValue | null): GridSize | null => {
  if (value?.kind !== 'number' || value.lanes[0] === undefined || value.lanes[1] === undefined) return null
  const w = Math.round(compAt(value.lanes[0], 0, 1))
  const h = Math.round(compAt(value.lanes[1], 0, 1))
  if (w <= 0 && h <= 0) return null
  return { width: Math.max(1, w || h), height: Math.max(1, h || w) }
}

const sameSize = (a: GridSize, b: GridSize) => a.width === b.width && a.height === b.height

/** Whether area `outer` holds all of area `inner`. */
const holds = (outer: GridArea, inner: GridArea) =>
  inner.column >= outer.column && inner.row >= outer.row && inner.column + inner.columns <= outer.column + outer.columns && inner.row + inner.rows <= outer.row + outer.rows

const areaKey = (a: GridArea | undefined) => (a ? `${a.column},${a.row},${a.columns}x${a.rows}` : '')

/**
 * Map graphs: a node's result depends on the map size, seed and the part of the map it works out; the entry node sets
 * the size and seed for the nodes after it; a node's Map inputs are read first, and its other wires are converted
 * against the first Map it is given (Biomes read its channels per cell). A run asked for part of the map (`window`)
 * works each node out over that part grown by how far the nodes after it read (`planWindows`), and each value is cut
 * to the part the node taking it works out. A node given a Size of its own makes a grid of its own: the nodes after it
 * work over that grid (the one of the first Map wired into them; with no Map, the one everything wired in shares).
 */
export const MAP_GRAPH_KIND: GraphKind<MapGraphEnv, GraphNodeIO> = {
  id: 'map',
  envKey: (env) => `${wholeKey(env)}|${areaKey(env.part)}`,
  wholeKey,
  adoptEntry(env, outputs, extent) {
    const map = Object.values(outputs).find((v) => v?.kind === 'map')
    if (map?.kind !== 'map') return env
    return { ...env, width: extent?.width ?? map.map.width, height: extent?.height ?? map.map.height, seed: map.map.seed }
  },
  plan: (doc, nodes, env) => (env.window ? { ...env, plan: planWindows(doc, nodes) } : env),
  nodeEnv: (env, nodeId) => (env.plan?.apart.has(nodeId) ? { ...env, part: undefined } : { ...env, part: partOf(env, nodeId) }),
  laidOver(env, wired) {
    const map = wired.find((w) => !w.part && w.spec.type.type === 'map')
    if (map) return map.own ? onOwnGrid(env, map.own) : env
    const grids = wired.filter((w) => gridSizeOf(w.value))
    const own = grids[0]?.own
    return own && grids.every((w) => w.own && sameSize(w.own, own)) ? onOwnGrid(env, own) : env
  },
  ownGrid(env, outputs, placed, input) {
    /** `size`, with what it is in full when a draft made it smaller: from the node's own Size, else from the grid it worked over. */
    const inFull = (size: GridSize | null): OwnGrid | null => {
      if (!size || !env.maxSide) return size
      const outputFull = Object.values(outputs).map((v) => (v ? gridFullOf(v) : null)).find((f) => f) ?? undefined
      const asked = placed ? null : sizeAsked(input(SIZE_PORT))
      const full = outputFull ?? asked ?? (env.own && sameSize(size, env.own) ? env.own.full : undefined)
      return full && !sameSize(full, size) ? { ...size, full } : size
    }
    const ran: GridSize = env.part ? { width: env.part.columns, height: env.part.rows } : env
    const map = Object.values(outputs).find((v) => v?.kind === 'map')
    if (map) {
      const size = gridSizeOf(map)
      return size && (env.own || !placed || !sameSize(size, ran)) ? inFull(size) : null
    }
    if (env.own && placed) return env.own
    return placed ? null : inFull(Object.values(outputs).map((v) => (v ? gridSizeOf(v) : null)).find((size) => size) ?? null)
  },
  carry(value, from, to, own, spec) {
    if (to.own || !to.part) return value
    // A grid of its own lies from the map's top-left cell: a node working out part of the map takes it as it lies there.
    if (own) return spec.ownSize || sameArea(to.part, wholeArea(to.width, to.height)) ? value : laidOverPart(value, own, to.part)
    return from.part && !from.own ? cutValue(value, from.part, to.part) : value
  },
  windowed: (env, area) => ({ ...env, window: area, plan: undefined, part: undefined }),
  within: (value, from, area) => (!from.part ? value : holds(from.part, area) ? cutValue(value, from.part, area) : null),
  readFirst: (spec) => spec.type.type === 'map',
  convertBase(env, read) {
    const map = read.find((v) => v?.kind === 'map')
    const part = env.part ?? wholeArea(env.width, env.height)
    return { width: part.columns, height: part.rows, map: map?.kind === 'map' ? map.map : null }
  },
  nodeIO(io, env) {
    const part = env.part ?? wholeArea(env.width, env.height)
    return {
      ...io,
      width: part.columns,
      height: part.rows,
      column: part.column,
      row: part.row,
      extent: { width: env.width, height: env.height },
      asked: env.window && env.plan && !env.plan.apart.has(io.nodeId) ? grownArea(env.window, env.plan.fed.get(io.nodeId) ?? 0, env.width, env.height) : part,
      area: (width, height) => (env.window ? grownArea(env.window, env.plan?.margins.get(io.nodeId) ?? 0, width, height) : wholeArea(width, height))
    }
  }
}

/** A given map read from its cell (`corner`) on: what a graph run on an area of a bigger map (a stamp) is given there. */
export function givenAt(reader: GivenReader, corner: { column: number; row: number }): GivenReader {
  if (!corner.column && !corner.row) return reader
  return {
    key: `${reader.key}@${corner.column},${corner.row}`,
    read: (area) => reader.read({ ...area, column: area.column + corner.column, row: area.row + corner.row })
  }
}
