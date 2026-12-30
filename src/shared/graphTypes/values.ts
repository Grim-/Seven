import type { DestinationRecord } from '../game/crossing/Destination'
import type { BehaviorRef, BurstRef, TriggerRef, VfxMotionRef, VfxShapeRef } from './effects'
import type { ColorStop, CurveStop, SpriteSelection } from './overTime'
import { domainOf, graphTypeRegistry, type PortType } from './types'

/** One number per cell, row by row over `width × height`. */
export interface Grid {
  width: number
  height: number
  values: Float32Array
  /** Its full size when a Draft run scaled it down (`maxSide`), so preview frames keep the real aspect/dimensions. */
  full?: { width: number; height: number }
}

/** One lane of a value: the same number everywhere, or one per cell. */
export type Comp = number | Grid

/** One discrete shape (a room, a corridor, an island), numbered by its place in its collection. */
export interface ShapeItem {
  id: string
  label?: string
  tags: string[]
  bounds: { x: number; y: number; width: number; height: number }
  center?: { x: number; y: number }
  /** Its number in the map it was made in, kept when a part of that map is cut out; left out, its place in its collection + 1. */
  number?: number
  /** The Biome this shape is (a Tile promoted to a constant Biome has id 0): written onto a Map with the shape. */
  biome?: { id: number; main: number }
  /** Details carried through unchanged (room type, critical path…). */
  data?: Record<string, unknown>
}

/** Shapes with their identity kept: `index` holds each cell's shape number (item place + 1; 0 = none). */
export interface ShapeCollection {
  width: number
  height: number
  items: ShapeItem[]
  index: Int32Array
  /** Which shapes connect to which (dungeon rooms by corridor), by item id. */
  links?: { a: string; b: string; length: number }[]
}

/** A Biome per cell, as its two parts: its code and its main Tile's code (code 0 = a Tile made a Biome). */
export interface BiomeField {
  id: Int32Array
  main: Int32Array
}

/**
 * A whole map. `channels` are its continuous Floats per cell (height, temperature, moisture…), the
 * only thing whole-map math changes. `categories` are discrete per-cell classes (coast class…).
 * `tiles` holds each cell's Tile code, always worked out from the cell's Biome and channels (a fixed
 * Tile is a constant Biome, id 0). `collections` are its named shape sets.
 */
export interface MapValue {
  width: number
  height: number
  seed: number
  channels: Record<string, Float32Array>
  /** The channel the Map gives when one Float per cell is taken from it whole. */
  primary: string | null
  categories: Record<string, Int32Array>
  tiles: Int32Array
  biome: BiomeField
  collections: Record<string, ShapeCollection>
  /** The collection the Map gives when Shapes are taken from it whole. */
  primaryCollection: string | null
  /** Things carried with the map for its consumers (tile mapping, landmarks…), by name. */
  attachments: Record<string, unknown>
}

/** A value on a wire, by what its type is made of. */
export type GraphValue =
  | { kind: 'number'; type: string; lanes: Comp[] }
  | { kind: 'tile'; code: Comp }
  | { kind: 'biome'; id: Comp; main: Comp }
  | { kind: 'enum'; value: string }
  | { kind: 'map'; map: MapValue }
  | { kind: 'curve'; stops: CurveStop[] }
  | { kind: 'gradient'; stops: ColorStop[] }
  | { kind: 'sprite'; sprite: SpriteSelection }
  | { kind: 'trigger'; trigger: TriggerRef }
  | { kind: 'behavior'; behavior: BehaviorRef }
  | { kind: 'vfxShape'; shape: VfxShapeRef }
  | { kind: 'vfxMotion'; motion: VfxMotionRef }
  /** Particles let out at once at set times after a layer starts. */
  | { kind: 'bursts'; bursts: BurstRef[] }
  /** A colour as `#rrggbb` or a theme colour's id, followed as the theme changes. */
  | { kind: 'vfxColor'; color: string }
  /** What a node gives its graph's result besides its ports (a VFX layer's settings): read by the result, never wired. */
  | { kind: 'config'; config: Readonly<Record<string, unknown>> }
  /** Plain text value carried over a wire (names, log entries, signals). */
  | { kind: 'string'; value: string }
  /** Dice roll expression (e.g. `2d6`, `1d8+3`, or flat `10`); rolls to a number when wired into numeric ports. */
  | { kind: 'dice'; formula: string }
  /** Runtime reference to a single game entity (player, NPC, creature, prop, or TriggerZone). */
  | { kind: 'entity'; id: string; map?: string; position?: [number, number]; hp?: number; maxHp?: number; name?: string }
  /** Ordered list of entity references (party, radius query, spawned group). */
  | { kind: 'entityList'; ids: string[] }
  /** Typed reference to a Seven domain Kind (`damageType`, `item`, `buff`, `faction`, `mapRef`, `weather`, etc.). */
  | { kind: 'ref'; refType: string; id: string }
  /** Somewhere in a world people can be sent. */
  | { kind: 'destination'; to: DestinationRecord }
  /** A game setting set on the node in its own editor, as that editor stores it. */
  | { kind: 'setting'; value: unknown }

export const isGrid = (comp: Comp): comp is Grid => typeof comp !== 'number'

export const gridOf = (width: number, height: number, values: Float32Array, full?: { width: number; height: number }): Grid =>
  full ? { width, height, values, full } : { width, height, values }

/** A lane over a `width × height` grid: a number everywhere, or a grid laid from the top-left (cells it misses are 0). */
export function compOver(comp: Comp, width: number, height: number): Float32Array {
  if (!isGrid(comp)) return new Float32Array(width * height).fill(comp)
  if (comp.width === width && comp.height === height) return comp.values
  const out = new Float32Array(width * height)
  const w = Math.min(width, comp.width)
  const h = Math.min(height, comp.height)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) out[y * width + x] = comp.values[y * comp.width + x]
  return out
}

/** A lane's number at cell `i` of a `width`-wide grid. */
export function compAt(comp: Comp, i: number, width: number): number {
  if (!isGrid(comp)) return comp
  if (comp.width === width) return comp.values[i] ?? 0
  const x = i % width
  const y = Math.floor(i / width)
  return x < comp.width && y < comp.height ? comp.values[y * comp.width + x] : 0
}

/** Applies `fn` to every number of a lane, keeping it one number or one per cell. */
export function mapComp(comp: Comp, fn: (v: number) => number): Comp {
  if (!isGrid(comp)) return fn(comp)
  const out = new Float32Array(comp.values.length)
  for (let i = 0; i < out.length; i++) out[i] = fn(comp.values[i])
  return gridOf(comp.width, comp.height, out)
}

/** Int codes as a lane. */
export const codesComp = (width: number, height: number, codes: Int32Array): Grid => gridOf(width, height, Float32Array.from(codes))

/** A lane's numbers as Int codes over a grid. */
export const compCodes = (comp: Comp, width: number, height: number): Int32Array => Int32Array.from(compOver(comp, width, height), Math.round)

export const numberValue = (type: string, lanes: Comp[]): GraphValue => ({ kind: 'number', type, lanes })

/** The port type a value has. */
export function typeOfValue(value: GraphValue): PortType {
  if (value.kind === 'number') return { type: value.type }
  if (value.kind === 'ref') return { type: value.refType }
  return { type: value.kind }
}

/** The size of the first grid in a value, else null. */
export function valueSize(value: GraphValue): { width: number; height: number } | null {
  const comps = value.kind === 'number' ? value.lanes : value.kind === 'tile' ? [value.code] : value.kind === 'biome' ? [value.id, value.main] : []
  const grid = comps.find(isGrid)
  if (grid) return { width: grid.width, height: grid.height }
  if (value.kind === 'map') return { width: value.map.width, height: value.map.height }
  return null
}

/** Whether `type` is a number type of this many lanes. */
export const lanesOfType = (type: string): number => (domainOf(type) === 'number' ? graphTypeRegistry.get(type)?.lanes ?? 1 : 0)
