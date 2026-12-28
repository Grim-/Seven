import {
  blankMap,
  compAt,
  compOver,
  gridOf,
  isGrid,
  numberValue,
  SIZE_PORT,
  rederiveTiles,
  cloneMap,
  seededUnit,
  graphTypeRegistry,
  inlineKey,
  type Comp,
  type Grid,
  type GridArea,
  type MapInputSpec,
  type GraphNodeIO,
  type GraphValue
} from '@shared/graphTypes'
import { draftDimensions } from '../boundedCache'
import { MAP_SIDE_MAX } from '../../mapLayers/mapSide'
import { BiomePort, BoolPort, FloatPort, IntPort, MapPort, RANGE_HINT, RangePort, Vec2Port, blurPort } from './ports'

/**
 * The Biome / Tile input of a node that makes or carves a shape: what that shape is. Takes a Biome, or
 * a Tile (promoted to a constant Biome); unwired it is `stored`, a Biome or Tile id.
 */
export const identityIn = (id: string, label: string, hint: string, stored: string): MapInputSpec =>
  new BiomePort(id, label, { hint, stored })

/** The Biome on an identity input (wired, set, or its default). */
export function identityOf(io: GraphNodeIO, id: string) {
  const v = io.input(id)
  return v?.kind === 'biome' ? { id: v.id, main: v.main } : null
}

const mean = (comp: Comp) => (isGrid(comp) ? comp.values.reduce((s, x) => s + x, 0) / Math.max(1, comp.values.length) : comp)

/** One lane of a number input as one number (the average of one that differs per cell); `fallback` when it has none. */
export function numIn(io: GraphNodeIO, id: string, fallback = 0, lane = 0): number {
  const v = io.input(id)
  const comp = v?.kind === 'number' ? (v.lanes[lane] ?? v.lanes[0]) : undefined
  return comp === undefined ? fallback : mean(comp)
}

/** The `placed` of a generator with a Size input (`SIZE_INPUT`): given a Size, it makes a grid of its own, not laid over the map. */
export const placedUnlessSized = (params: Record<string, unknown>, wired: (port: string) => boolean): boolean => !wired(SIZE_PORT) && params[inlineKey(SIZE_PORT)] === undefined

/** The `placed` of a node that makes a thing of its own size (a stamp). */
export const notPlaced = (): boolean => false

/** The `reach` of a node with a Blur (`blurPort`): its widest blur. */
export const blurReach = (params: Record<string, unknown>, wired: (port: string) => boolean): number => reachOf(params, wired, blurPort())

/** How far rebuilding a map's coast rings (`setLand`, two rings) reads past a cell. */
export const COAST_RING_REACH = 2

/**
 * How far a node reads past a cell (`GraphNodeSpec.reach`) when that is the largest number an input is set to (a radius, a
 * strength): its control value, else its default. Wired, what it carries is known only as the node runs: the node then
 * measures it (`measuredReach`) and reads that far itself, so it adds nothing here.
 */
export function reachOf(params: Record<string, unknown>, wired: (port: string) => boolean, spec: MapInputSpec): number {
  if (wired(spec.id)) return 0
  const raw = params[inlineKey(spec.id)] ?? spec.stored
  const value = (raw === undefined ? null : graphTypeRegistry.get(spec.type.type)?.inline?.(raw)) ?? spec.default ?? null
  const set = value?.kind === 'number' ? value.lanes.filter((lane): lane is number => typeof lane === 'number') : []
  return set.length ? Math.max(0, ...set) : 0
}

/**
 * A Vector2 input read as a low–high range: a number in it picked by the node's seed (the same seed
 * always picks the same number). X = Y gives exactly that number.
 */
export function pickIn(io: GraphNodeIO, id: string, fallback = 0): number {
  const a = numIn(io, id, fallback, 0)
  const b = numIn(io, id, a, 1)
  const lo = Math.min(a, b)
  const hi = Math.max(a, b)
  return hi - lo < 1e-9 ? lo : lo + seededUnit(io.seed, `${io.nodeId}:${id}`) * (hi - lo)
}

/** `pickIn` for whole numbers: every whole number from low to high is as likely. */
export function intPickIn(io: GraphNodeIO, id: string, fallback = 0): number {
  const lo = Math.round(Math.min(numIn(io, id, fallback, 0), numIn(io, id, fallback, 1)))
  const hi = Math.round(Math.max(numIn(io, id, fallback, 0), numIn(io, id, fallback, 1)))
  return hi <= lo ? lo : lo + Math.floor(seededUnit(io.seed, `${io.nodeId}:${id}`) * (hi - lo + 1))
}

export { RANGE_HINT }

type Span = MapInputSpec['span']
export const floatIn = (id: string, label: string, def: number, span?: Span, hint?: string, section?: string): MapInputSpec =>
  new FloatPort(id, label, { default: def, span, hint, section })
export const intIn = (id: string, label: string, def: number, span?: Span, hint?: string, section?: string): MapInputSpec =>
  new IntPort(id, label, { default: def, span, hint, section })
export const vec2In = (id: string, label: string, def: [number, number], span?: Span, hint?: string, section?: string): MapInputSpec =>
  new Vec2Port(id, label, { default: def, span, hint, section })
export const boolIn = (id: string, label: string, on: boolean, hint?: string, section?: string): MapInputSpec =>
  new BoolPort(id, label, { default: on, hint, section })
export const rangeIn = (id: string, label: string, def: [number, number], span: Span, section?: string): MapInputSpec =>
  new RangePort(id, label, { default: def, span, section })
export const fieldIn = (id: string, label: string, hint: string): MapInputSpec =>
  new FloatPort(id, label, { hint, optional: true, wireOnly: true })

/** One lane of an input as a per-cell reader: the cell's value when it is per cell, else the one value (or `fallback`). */
export function laneAt(io: GraphNodeIO, id: string, fallback: number, lane = 0): (cell: number, width: number) => number {
  const v = io.input(id)
  const comp = v?.kind === 'number' ? v.lanes[lane] : undefined
  return comp === undefined ? () => fallback : (cell, width) => compAt(comp, cell, width)
}

/** A Float input as a `width × height` grid; null when it has nothing. */
export function gridIn(io: GraphNodeIO, id: string, width: number, height: number): Float32Array | null {
  const v = io.input(id)
  return v?.kind === 'number' && v.lanes[0] !== undefined ? compOver(v.lanes[0], width, height) : null
}

/** A Float that differs per cell. */
export const fieldValue = (width: number, height: number, values: Float32Array): GraphValue =>
  numberValue('float', [gridOf(width, height, values)])

/** The optional Size input of a generator (folded under Settings; defaults to Map Root's size). */
export const SIZE_INPUT: MapInputSpec = new Vec2Port(SIZE_PORT, 'Map size', {
  hint: 'Width × height in tiles of what this node makes. It follows the map’s size until you set another.',
  optional: true,
  section: 'Size',
  common: true,
  span: { min: 1, max: MAP_SIDE_MAX, step: 1 },
  placeholderIn: ({ width, height }) => (width && height ? numberValue('vec2', [width, height]) : undefined)
})

/** The required Map input of a node that changes a map. */
export const MAP_TO_CHANGE: MapInputSpec = new MapPort('in', 'Map', { hint: 'The map to change.' })

/** A generator's optional Map input: the map it builds on. */
export const MAP_INPUT: MapInputSpec = new MapPort('in', 'Map', { hint: 'Map to build on', optional: true })

/**
 * The centroid of each distinct non-zero integer region ID in ID grids added area by area: each area's cells count where
 * they lie in the whole (the grid's top-left cell at `origin` in it), so parts of one grid add up to the whole grid's.
 */
export class RegionCentroids {
  private readonly acc = new Map<number, { sx: number; sy: number; n: number }>()

  /** Adds the cells of `grid` in `area` (cells of the grid). */
  add(grid: Grid, area: GridArea, origin: { column: number; row: number } = { column: 0, row: 0 }): void {
    const { width, values } = grid
    for (let r = area.row; r < area.row + area.rows; r++) {
      for (let c = area.column; c < area.column + area.columns; c++) {
        const id = Math.round(values[r * width + c])
        if (id <= 0) continue
        const cur = this.acc.get(id)
        if (cur) {
          cur.sx += c + origin.column
          cur.sy += r + origin.row
          cur.n++
        } else this.acc.set(id, { sx: c + origin.column, sy: r + origin.row, n: 1 })
      }
    }
  }

  /** Each region's centroid `{ id, x, y }`, by id. */
  centroids(): { id: number; x: number; y: number }[] {
    return [...this.acc.entries()].sort((a, b) => a[0] - b[0]).map(([id, s]) => ({ id, x: s.sx / s.n, y: s.sy / s.n }))
  }
}

/** Centroid `{ id, x, y }` of each distinct non-zero integer region ID in a `Float32Array` ID grid. */
export function regionCentroids(grid: Grid): { id: number; x: number; y: number }[] {
  const all = new RegionCentroids()
  all.add(grid, { column: 0, row: 0, columns: grid.width, rows: grid.height })
  return all.centroids()
}

/**
 * The cells a generator works out: the size wired into Size (a grid of its own, from its own top-left: column and row 0),
 * else the wired Map's, else the part of the map the run works out (at least one tile each way). `column` and `row` are
 * where its top-left cell lies, and `whole` the size of all it is part of, for whatever it works out from where a cell is.
 */
export function sizeIn(io: GraphNodeIO): { column: number; row: number; width: number; height: number; whole: { width: number; height: number } } {
  if (io.input(SIZE_PORT)) {
    const w = numIn(io, SIZE_PORT, io.extent.width, 0)
    const h = numIn(io, SIZE_PORT, w, 1)
    const set = { width: Math.max(1, Math.round(w)), height: Math.max(1, Math.round(h)) }
    // A draft makes it no bigger than it makes the map.
    const { width, height } = io.env.maxSide ? draftDimensions(set.width, set.height, io.env.maxSide) : set
    const own = { width, height }
    return { column: 0, row: 0, ...own, whole: own }
  }
  const map = io.input('in')
  const { width, height } = map?.kind === 'map' ? map.map : io
  return { column: io.column, row: io.row, width, height, whole: io.extent }
}

/**
 * Where a `width` × `height` grid a node works on lies: over the part of the map the run works out when it is that size
 * (its top-left at `column`, `row` of a map `whole` in size), else a grid of its own, from its own top-left.
 */
export function placeOf(io: GraphNodeIO, width: number, height: number): { column: number; row: number; whole: { width: number; height: number } } {
  return width === io.width && height === io.height ? { column: io.column, row: io.row, whole: io.extent } : { column: 0, row: 0, whole: { width, height } }
}

/** The Map wired into `id`, else a blank one of the node's size. */
export function mapIn(io: GraphNodeIO, id = 'in') {
  const v = io.input(id)
  if (v?.kind === 'map') return v.map
  const { width, height } = sizeIn(io)
  return blankMap(width, height, io.seed)
}

/**
 * `run` over every field of a value, giving back the same type: each lane of a number (one that is
 * the same everywhere counts as filling the graph's size), or each continuous channel of a Map (its
 * biome-derived tiles re-resolve; stamped tiles are kept). Null for anything else. `key` names the field as `fieldsOf`
 * (`passes.ts`) does.
 */
export function eachField(
  io: GraphNodeIO,
  value: GraphValue | null,
  run: (values: Float32Array, width: number, height: number, key: string) => Float32Array
): GraphValue | null {
  if (value?.kind === 'number') {
    return numberValue(
      value.type,
      value.lanes.map((c, i) => {
        const g = isGrid(c) ? c : gridOf(io.width, io.height, compOver(c, io.width, io.height))
        return gridOf(g.width, g.height, run(g.values, g.width, g.height, `lane:${i}`))
      })
    )
  }
  if (value?.kind !== 'map') return null
  const out = cloneMap(value.map)
  for (const [name, values] of Object.entries(out.channels)) out.channels[name] = run(values, out.width, out.height, `channel:${name}`)
  return { kind: 'map', map: rederiveTiles(out) }
}
