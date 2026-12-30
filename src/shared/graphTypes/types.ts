import type { PortShape, PortTone } from '../extensions/nodes/nodeDef'
import { ExtensionRegistry, type RegisteredExtension } from '../extensions/registry'
import type { RampSpec } from './ramp'
import type { GraphValue, MapValue } from './values'

/** What a type is made of: numbers in lanes, a choice, a tile, a biome, a whole map, or "any number". */
export type GraphTypeDomain =
  | 'number'
  | 'enum'
  | 'tile'
  | 'biome'
  | 'map'
  | 'poly'
  | 'curve'
  | 'gradient'
  | 'sprite'
  | 'trigger'
  | 'behavior'
  | 'vfxColor'
  | 'bursts'
  | 'vfxShape'
  | 'vfxMotion'
  | 'string'
  | 'dice'
  | 'entity'
  | 'entityList'
  | 'ref'
  | 'destination'
  | 'setting'

/**
 * One wireable type, shared by every graph kind. Numbers are lanes of Floats (Vector2 = 2 lanes);
 * a type that is `fieldable` can also be carried one per cell (Field[T]).
 */
export interface GraphTypeDef extends RegisteredExtension {
  readonly id: string
  readonly label: string
  readonly domain: GraphTypeDomain
  /** Float lanes of a number type. */
  readonly lanes?: number
  /** Names of the lanes, in order (`x`, `y` / `r`, `g`, `b`, `a`): each is a sub-port. */
  readonly parts?: readonly string[]
  /** Sub-ports that reduce every lane to one Float (`length`, `avg`, `lum`). */
  readonly reductions?: readonly string[]
  /** Another type with the same lanes this one is a view of (Color of Vector4). */
  readonly viewOf?: string
  /** Whole numbers, flags or choices rather than continuous values. */
  readonly discrete?: boolean
  /** Named parts a value of this type unfolds into, each with its own type (a Tile's `walkable`, `color`…). */
  readonly unfolds?: readonly { id: string; label?: string; type: string }[]
  /** Human-readable labels for each part (lanes, reductions, unfolds, fixed parts), by part id. */
  readonly partLabels?: Readonly<Record<string, string>>
  /** A short line saying what each of its parts is (lanes, reductions, unfolds, fixed parts), by part id: its socket's tooltip. */
  readonly partHints?: Readonly<Record<string, string>>
  /** How a number becomes this type, when a port can take it more than one way (`code`, `ramp`). */
  readonly modes?: readonly GraphPortMode[]
  /** Can be carried one per cell (Field[T]). */
  readonly fieldable: boolean
  /** The control an unwired port of this type is edited with (`scrub`, `vector`, `color`, `tile`…), null for none. */
  readonly widget: string | null
  /** The colour its ports and wires are drawn in (a port tone name). */
  readonly tone?: PortTone
  /** Visual socket shape (`'flow'` chevron, `'value'` circle, or `'collection'` diamond). */
  readonly shape?: PortShape
  /** Plain-English legend family grouping related types (`'Flow'`, `'Numbers'`, `'Characters'`, `'World & Maps'`…). */
  readonly family?: string
  /** Semantic flow role for layout & routing (`'event'` for control/trigger ports, `'data'` default). */
  readonly flow?: 'event' | 'data'
  /** Logic Boards list a Value node for this type (a constant, or a pick from its picker). */
  readonly valueNode?: GraphValueNodeSpec
  /** Its values carry tags (a character's, an Item's, a World's): it wires into a Has Tag check. */
  readonly tagged?: boolean
  /** No wire carries it: an input of it is only ever set on the node. */
  readonly unwired?: boolean
  /** The entry kind its stored value is the id of (an Item, a Faction): exports bring that entry along, and a game param naming one is set through this type. */
  readonly names?: string
  /** How a value of this type reads in a few words (what a wire carried in a run); without it, what its control would store. `nameOf` names a stored id. */
  describe?(value: GraphValue, nameOf: (id: string) => string): string
  /** The value an unwired port holds from what its control stored (numbers, a code, a choice); null if unreadable. */
  inline?(raw: unknown): GraphValue | null
  /** What its control would store for a value: the reverse of `inline` (a config written from a graph reads it). */
  stored?(value: GraphValue): unknown
}

/** The Value node a type gets on Logic Boards: its stable node id, where it is listed and its starting value. */
export interface GraphValueNodeSpec {
  readonly id: string
  /** Subgroup id within the Logic Board `values` group. */
  readonly subgroup: string
  readonly icon: string
  /** Node label when it should differ from the type's label. */
  readonly label?: string
  readonly default?: GraphValue
  readonly span?: { min: number; max: number; step?: number }
}

/**
 * How a number reaches a Tile or Biome port. `code`: the exact fixed code (0 = Empty / None).
 * `ramp`: a position along the port's ramp of Tiles or Biomes (a list, or a Biome's rules).
 */
export type GraphPortMode = 'code' | 'ramp'

/** A port's type: which registered type id it carries, and (Tile / Biome ports) the mode set on it. */
export interface PortType {
  type: string
  mode?: GraphPortMode
}

/** How a wire reaches a port: unchanged, converted (each step named), or refused with the reason. */
export type WireResolution =
  | { fit: 'same'; result: PortType; steps: []; rule: string }
  | { fit: 'converted'; result: PortType; steps: string[]; rule: string }
  | { fit: 'rejected'; reason: string }

/**
 * What a conversion works with besides the value: the graph's size, the Map the receiving node is
 * given (Biomes read its channels per cell), the ramp set on the port, and where to say what went wrong.
 */
export interface ConvertContext {
  width: number
  height: number
  map: MapValue | null
  ramp: RampSpec | null
  issues: string[]
  /** The run's own random numbers, for a conversion that rolls. */
  random?: () => number
}

/** A conversion rule's answer: what the port receives and how, or why it can't. */
export type ConversionOutcome =
  | {
      result: PortType
      /** What the conversion does, in plain words; empty when the value passes unchanged. */
      step?: string
    }
  | { reject: string }

/** One row of the wiring matrix: the source/target pairs it covers and what it does with them. */
export interface GraphConversion extends RegisteredExtension {
  readonly id: string
  /** It rolls: converting the same value again may give another answer, so a run keeps the one it got. */
  readonly rolls?: boolean
  applies(from: PortType, to: PortType): boolean
  resolve(from: PortType, to: PortType): ConversionOutcome
  /** The value turned into what `to` (the resolved result) takes. */
  convert(value: GraphValue, from: PortType, to: PortType, ctx: ConvertContext): GraphValue
}

export const graphTypeRegistry = new ExtensionRegistry<GraphTypeDef>('graphTypes')
export const graphConversionRegistry = new ExtensionRegistry<GraphConversion>('graphConversions')

export function registerGraphType(def: GraphTypeDef, ownerId?: string | null): () => void {
  return graphTypeRegistry.register(def, ownerId ?? null)
}

export function registerGraphConversion(def: GraphConversion, ownerId?: string | null): () => void {
  return graphConversionRegistry.register(def, ownerId ?? null)
}

export const portType = (type: string, mode?: GraphPortMode): PortType => (mode ? { type, mode } : { type })

export const domainOf = (type: string): GraphTypeDomain | undefined => graphTypeRegistry.get(type)?.domain

/** Display label for a port type. */
export function portTypeLabel(port: PortType): string {
  return graphTypeRegistry.get(port.type)?.label ?? port.type
}

/** Socket shape for a port type (`'flow'` for event pulses, `'collection'` for lists/maps/fields, `'value'` for single values). */
export function portShapeOf(typeId: string | null | undefined, spatial = false): PortShape {
  const def = typeId ? graphTypeRegistry.get(typeId) : undefined
  if (def?.flow === 'event' || def?.shape === 'flow') return 'flow'
  if (spatial || def?.shape === 'collection') return 'collection'
  return def?.shape ?? 'value'
}
