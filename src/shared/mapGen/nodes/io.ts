import {
  blankMap,
  compAt,
  compOver,
  gridOf,
  isGrid,
  numberValue,
  rederiveTiles,
  cloneMap,
  seededUnit,
  type Comp,
  type MapInputSpec,
  type GraphNodeIO,
  type GraphValue
} from '@shared/graphTypes'

/**
 * The Biome / Tile input of a node that makes or carves a shape: what that shape is. Takes a Biome, or
 * a Tile (promoted to a constant Biome); unwired it is `stored`, a Biome or Tile id.
 */
export const identityIn = (id: string, label: string, hint: string, stored: string): MapInputSpec => ({
  id,
  label,
  hint,
  type: { type: 'biome', rank: 'any' },
  stored
})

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

export const RANGE_HINT = 'Low and high: the node picks a number between them by its seed. Set both the same for exactly that number.'

type Span = MapInputSpec['span']
const valueIn = (type: string, lanes: number[]) => (id: string, label: string, def: number | [number, number], span?: Span, hint?: string, section?: string): MapInputSpec => ({
  id,
  label,
  hint,
  section,
  type: { type, rank: 'value' },
  default: numberValue(type, Array.isArray(def) ? def : lanes.map(() => def)),
  span
})
/** Input builders: a value the node reads as one number (or a low–high pair), with its control span. */
export const floatIn = valueIn('float', [0])
export const intIn = valueIn('int', [0])
export const vec2In = valueIn('vec2', [0, 0])
export const boolIn = (id: string, label: string, on: boolean, hint?: string, section?: string): MapInputSpec => ({
  id,
  label,
  hint,
  section,
  type: { type: 'bool', rank: 'value' },
  default: numberValue('bool', [on ? 1 : 0])
})
/** A low–high pair the node picks a number from by its seed (`pickIn`). */
export const rangeIn = (id: string, label: string, def: [number, number], span: Span, section?: string): MapInputSpec =>
  vec2In(id, label, def, span, RANGE_HINT, section)
/** The input taking one value or one per cell (`laneAt` reads it per cell). */
export const perCell = (spec: MapInputSpec): MapInputSpec => ({ ...spec, type: { ...spec.type, rank: 'any' } })

/** One lane of an input as a per-cell reader: the cell's value when it is per cell, else the one value (or `fallback`). */
export function laneAt(io: GraphNodeIO, id: string, fallback: number, lane = 0): (cell: number, width: number) => number {
  const v = io.input(id)
  const comp = v?.kind === 'number' ? v.lanes[lane] : undefined
  return comp === undefined ? () => fallback : (cell, width) => compAt(comp, cell, width)
}
/** An optional Float that differs per cell; only a wire sets it. */
export const fieldIn = (id: string, label: string, hint: string): MapInputSpec => ({ id, label, hint, type: { type: 'float', rank: 'field' }, optional: true, wireOnly: true })

/** A Float input as a `width × height` grid; null when it has nothing. */
export function gridIn(io: GraphNodeIO, id: string, width: number, height: number): Float32Array | null {
  const v = io.input(id)
  return v?.kind === 'number' && v.lanes[0] !== undefined ? compOver(v.lanes[0], width, height) : null
}

/** A Float that differs per cell. */
export const fieldValue = (width: number, height: number, values: Float32Array): GraphValue =>
  numberValue('float', [gridOf(width, height, values)])

/** The optional Size input of a generator. */
export const SIZE_INPUT: MapInputSpec = {
  id: 'size',
  label: 'Size',
  hint: 'Width × height in tiles',
  type: { type: 'vec2', rank: 'value' },
  optional: true
}

/** The Map type, one per graph (not per cell). */
export const MAP_TYPE = { type: 'map', rank: 'value' } as const

/** The required Map input of a node that changes a map. */
export const MAP_TO_CHANGE: MapInputSpec = { id: 'in', label: 'Map', hint: 'The map to change.', type: MAP_TYPE }

/** A generator's optional Map input: the map it builds on. */
export const MAP_INPUT: MapInputSpec = {
  id: 'in',
  label: 'Map',
  hint: 'Map to build on',
  type: { type: 'map', rank: 'value' },
  optional: true
}

/** The size wired into Size, else the wired Map's, else the graph's (at least one tile each way). */
export function sizeIn(io: GraphNodeIO): { width: number; height: number } {
  if (io.input('size')) {
    const w = numIn(io, 'size', io.width, 0)
    const h = numIn(io, 'size', w, 1)
    return { width: Math.max(1, Math.round(w)), height: Math.max(1, Math.round(h)) }
  }
  const map = io.input('in')
  return map?.kind === 'map' ? { width: map.map.width, height: map.map.height } : { width: io.width, height: io.height }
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
 * biome-derived tiles re-resolve; stamped tiles are kept). Null for anything else.
 */
export function eachField(
  io: GraphNodeIO,
  value: GraphValue | null,
  run: (values: Float32Array, width: number, height: number) => Float32Array
): GraphValue | null {
  if (value?.kind === 'number') {
    return numberValue(
      value.type,
      value.lanes.map((c) => {
        const g = isGrid(c) ? c : gridOf(io.width, io.height, compOver(c, io.width, io.height))
        return gridOf(g.width, g.height, run(g.values, g.width, g.height))
      })
    )
  }
  if (value?.kind !== 'map') return null
  const out = cloneMap(value.map)
  for (const [name, values] of Object.entries(out.channels)) out.channels[name] = run(values, out.width, out.height)
  return { kind: 'map', map: rederiveTiles(out) }
}

/** The low and high of a field (0..1 when it is flat). */
export function extentOf(values: Float32Array): { lo: number; hi: number } {
  let lo = Infinity
  let hi = -Infinity
  for (const v of values) {
    if (v < lo) lo = v
    if (v > hi) hi = v
  }
  return hi - lo < 1e-9 ? { lo: 0, hi: 1 } : { lo, hi }
}
