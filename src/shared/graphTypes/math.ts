import { rederiveTiles } from './biomes'
import { cloneMap } from './map'
import { convertWire, polyLift } from './resolve'
import { graphTypeRegistry } from './types'
import { compAt, compOver, gridOf, isGrid, lanesOfType, numberValue, typeOfValue, type Comp, type GraphValue, type MapValue } from './values'

/** What a math node does with the numbers at one cell (one lane of each input). */
export type MathApply = (v: readonly number[]) => number

const mean = (comp: Comp) => (isGrid(comp) ? comp.values.reduce((s, x) => s + x, 0) / Math.max(1, comp.values.length) : comp)

/** `apply` over one lane of each input: one number when none differ per cell, else per cell over `size` (or the first grid's). */
function combineLane(parts: readonly Comp[], apply: MathApply, size?: { width: number; height: number }): Comp {
  const grid = size ?? parts.find(isGrid)
  if (!grid) return apply(parts.map(mean))
  const { width, height } = grid
  const cols = parts.map((p) => (isGrid(p) ? compOver(p, width, height) : p))
  const out = new Float32Array(width * height)
  const args = new Array<number>(parts.length)
  for (let i = 0; i < out.length; i++) {
    for (let k = 0; k < cols.length; k++) {
      const c = cols[k]
      args[k] = typeof c === 'number' ? c : c[i]
    }
    out[i] = apply(args)
  }
  return gridOf(width, height, out)
}

/** A discrete result stays what its type says: an Int rounds, a Bool is 1 where above 0. */
function settle(comp: Comp, type: string): Comp {
  const def = graphTypeRegistry.get(type)
  if (!def?.discrete) return comp
  const fix = type === 'bool' ? (v: number) => (v > 0 ? 1 : 0) : Math.round
  return isGrid(comp) ? gridOf(comp.width, comp.height, comp.values.map(fix)) : fix(comp)
}

/** Where the grid being worked lies in the map it is part of: its corner there, and the map's width. */
export interface CellPlace {
  column: number
  row: number
  whole: { width: number }
}

/** Where a grid of a size lies in the whole map. */
export type PlaceOfGrid = (width: number, height: number) => CellPlace

/** The threshold of cell `i` of a grid `width` wide lying at `at`, by its place in the whole map, so a map worked in parts matches one worked whole. */
const thresholdAt = (i: number, width: number, at: CellPlace | undefined): number =>
  cellThreshold(at ? (at.row + Math.floor(i / width)) * at.whole.width + at.column + (i % width) : i)

/** A fixed 0–1 threshold per cell, scattered so neighbours differ (the same every run). */
function cellThreshold(i: number): number {
  let h = Math.imul(i ^ 0x9e3779b9, 0x85ebca6b)
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

/**
 * Which operand each cell takes when operands are picked between, not mixed (Tiles, Biomes, a Map's
 * Biomes): `apply` run over the operands' places (0, 1, …) with the controls. A place between two
 * operands is shared out over the cells: at 0.3 between A and B, 3 cells in 10 take B.
 */
function pickPlaces(count: number, controls: readonly Comp[], apply: MathApply, size: { width: number; height: number } | undefined, at: CellPlace | undefined): Comp {
  const places = Array.from({ length: count }, (_, k) => k)
  const pick = combineLane([...places, ...controls], apply, size)
  const width = isGrid(pick) ? pick.width : (size?.width ?? 1)
  const placeAt = (v: number, i: number) => {
    const low = Math.floor(v)
    return Math.max(0, Math.min(count - 1, v - low > thresholdAt(i, width, at) ? low + 1 : low))
  }
  if (!isGrid(pick)) {
    if (!size || Number.isInteger(pick)) return Math.max(0, Math.min(count - 1, Math.round(pick)))
    return gridOf(size.width, size.height, Float32Array.from({ length: size.width * size.height }, (_, i) => placeAt(pick, i)))
  }
  return gridOf(pick.width, pick.height, pick.values.map((v, i) => placeAt(v, i)))
}

/**
 * Whole-map math: every continuous channel of every map wired in, worked cell by cell over the first
 * map's size (a number operand counts as its first lane there; a map without a channel counts as 0).
 * Each cell's Biome and coast band are picked from the map operands as Tiles and Biomes are; shapes and
 * other categories are the first map's; every Tile re-resolves from the new channels and Biomes.
 */
function mapMath(operands: readonly GraphValue[], controls: readonly Comp[], apply: MathApply, placeOf: PlaceOfGrid | undefined): MapValue {
  const base = operands.find((v): v is Extract<GraphValue, { kind: 'map' }> => v.kind === 'map')!.map
  const { width, height } = base
  const out = cloneMap(base)
  const names = new Set(operands.flatMap((v) => (v.kind === 'map' ? Object.keys(v.map.channels) : [])))
  for (const name of names) {
    const parts = operands.map<Comp>((v) => {
      if (v.kind === 'number') return v.lanes[0] ?? 0
      if (v.kind !== 'map') return 0
      const ch = v.map.channels[name]
      return ch ? gridOf(v.map.width, v.map.height, ch) : 0
    })
    const result = combineLane([...parts, ...controls], apply, { width, height })
    if (isGrid(result)) out.channels[name] = result.values
  }
  const place = pickPlaces(operands.length, controls, apply, { width, height }, placeOf?.(width, height))
  for (let i = 0; i < out.tiles.length; i++) {
    const from = operands[Math.round(compAt(place, i, width))]
    if (from?.kind !== 'map' || from.map.width !== width || from.map.height !== height) continue
    out.biome.id[i] = from.map.biome.id[i]
    out.biome.main[i] = from.map.biome.main[i]
    const coast = from.map.categories.coast
    if (coast && out.categories.coast) out.categories.coast[i] = coast[i]
  }
  return rederiveTiles(out)
}

/** Per cell, the code of the operand `place` picks (each operand already in the result's domain). */
const pickComp = (place: Comp, comps: readonly Comp[], width: number, height: number): Comp =>
  isGrid(place) || comps.some(isGrid)
    ? gridOf(width, height, Float32Array.from({ length: width * height }, (_, i) => compAt(comps[Math.round(compAt(place, i, width))], i, width)))
    : compAt(comps[Math.round(place as number)], 0, 1)

/**
 * `apply` over the operands at the type they lift to (`polyLift`): a Map when any is one; a Biome /
 * Tile picked per cell when any is one (codes are never mixed); else a number type whose every lane
 * is worked, per cell when any input differs per cell. Controls are read as Floats and passed after
 * the operands. Each input reaches its type through the one resolver; what it says goes into `issues`.
 * `placeOf` says where a grid of a size lies in the whole map, when it may be a part of one.
 */
export function mathOver(operands: readonly GraphValue[], apply: MathApply, issues: string[], controls: readonly GraphValue[] = [], placeOf?: PlaceOfGrid): GraphValue | null {
  const size =
    [...operands, ...controls].map((v) => (v.kind === 'map' ? v.map : v.kind === 'number' ? v.lanes.find(isGrid) : undefined)).find((g) => g) ?? null
  const ctx = { width: size?.width ?? 1, height: size?.height ?? 1, map: null, ramp: null, issues }
  const reach = (values: readonly GraphValue[], type: string) => {
    const lifts = values.map((v) => convertWire(v, { type }, ctx))
    for (const l of lifts) if ('reason' in l) issues.push(l.reason)
    return lifts.every((l) => 'value' in l) ? lifts.map((l) => (l as { value: GraphValue }).value) : null
  }
  const ctrl = reach(controls, 'float')
  if (!ctrl) return null
  const ctrlComps = ctrl.map((v) => (v.kind === 'number' ? (v.lanes[0] ?? 0) : 0))
  if (operands.some((v) => v.kind === 'map')) return { kind: 'map', map: mapMath(operands, ctrlComps, apply, placeOf) }

  const lifted = polyLift(operands.map(typeOfValue))
  const lifts = reach(operands, lifted.type)
  if (!lifts) return null
  const { width, height } = ctx
  if (lifted.type === 'biome' || lifted.type === 'tile') {
    const place = pickPlaces(lifts.length, ctrlComps, apply, size ? { width, height } : undefined, placeOf?.(width, height))
    const comps = (k: 'id' | 'main' | 'code') => lifts.map((v) => (v as Record<string, unknown>)[k] as Comp)
    return lifted.type === 'tile'
      ? { kind: 'tile', code: pickComp(place, comps('code'), width, height) }
      : { kind: 'biome', id: pickComp(place, comps('id'), width, height), main: pickComp(place, comps('main'), width, height) }
  }
  const lanes = lanesOfType(lifted.type)
  const lanesIn = lifts.map((v) => (v.kind === 'number' ? v.lanes : []))
  return numberValue(
    lifted.type,
    Array.from({ length: lanes }, (_, k) => settle(combineLane([...lanesIn.map((ls) => ls[k] ?? 0), ...ctrlComps], apply), lifted.type))
  )
}
