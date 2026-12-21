import type { NodeDef, PortSpec } from '../extensions/nodes/nodeDef'
import type { ExtensionParamField } from '../extensions/paramSchema'
import type { GraphEnv } from './evaluate'
import type { MapGraphEnv } from './mapGraphKind'
import type { PortType } from './types'
import type { GraphValue } from './values'

/**
 * An input of a map node: its type, and the value it holds when nothing is wired and no control value
 * is set. `span` is only the range its control scrubs over; values are never clamped to it.
 */
export interface MapInputSpec extends PortSpec {
  type: PortType
  /** Optional fixed choice list for enum-like inline inputs (rendered as a picker, never a raw text box). */
  choices?: readonly { value: string; label: string }[]
  /** Nothing wired and nothing set is fine (the node does without). */
  optional?: boolean
  default?: GraphValue
  /**
   * Shown in its control while nothing is wired or set, when the node's consumer then uses a value of
   * its own (a VFX layer leaves the setting out and the runtime's own value plays). The input itself
   * stays empty: unlike `default`, the node never receives it.
   */
  placeholder?: GraphValue
  /**
   * The default as its control stores it (a Tile or Biome id), read through the type's `inline` when
   * the node runs: for defaults that only exist once their registry is filled.
   */
  stored?: unknown
  /**
   * A control of the operation (Lerp's T, Step's Edge, Power's Exponent), not a value it works on: read
   * as a Float, it never sets the result's type, only makes the result per cell when it is.
   */
  control?: boolean
  /** Takes only a wire, never an inline value: a per-cell override, where one number for every cell means nothing. */
  wireOnly?: boolean
  span?: { min: number; max: number; step?: number }
  /** Heading the input is listed under on the node. */
  section?: string
  /**
   * Names of the parts this input unfolds into (one per part of its type: Start / End for a Vector2
   * range); the type's own part names when unset. Each part is its own socket (`port.part`).
   */
  partLabels?: readonly string[]
}

/** An output of a map node: its type. */
export interface MapOutputSpec extends PortSpec {
  type: PortType
}

/** What a node of any graph kind is given while it runs. */
export interface GraphNodeIOBase<E extends GraphEnv = GraphEnv> {
  /** An input's value, converted to the port's type; null when it has none. */
  input(id: string): GraphValue | null
  /** Whether an input port has an incoming wire attached (even if the upstream node failed). */
  wired?(id: string): boolean
  /** A setting (with its default when unset). */
  param(key: string): unknown
  nodeId: string
  /** The graph's seed, mixed with the node's own when it has one. */
  seed: number
  /** The run's environment (a calling graph's inputs, the graphs it runs inside). */
  env: E
  /** Says what went wrong or was left out, shown on the node. */
  issue(message: string): void
}

/** What a map node is given while it runs: the grid its per-cell values are laid over, too. */
export interface GraphNodeIO extends GraphNodeIOBase<MapGraphEnv> {
  width: number
  height: number
}

/** A node's outputs; a node may work asynchronously (generators). */
export type GraphNodeResult = Partial<Record<string, GraphValue>>

/** A map node: run with a map node's `GraphNodeIO`. */
export type MapNodeSpec = GraphNodeSpec<GraphNodeIO>

/** A kind of graph node: typed inputs and outputs, settings, and how outputs follow from inputs given `IO`. */
export interface GraphNodeSpec<IO extends GraphNodeIOBase<GraphEnv> = GraphNodeIOBase> extends NodeDef<MapInputSpec, MapOutputSpec> {
  readonly inputs: readonly MapInputSpec[]
  readonly outputs: readonly MapOutputSpec[]
  /** Extra settings that depend on the current ones. */
  readonly paramsFor?: (params: Record<string, unknown>) => readonly ExtensionParamField[]
  /** Extra inputs / outputs that depend on the current settings. */
  readonly inputsFor?: (params: Record<string, unknown>) => readonly MapInputSpec[]
  readonly outputsFor?: (params: Record<string, unknown>) => readonly MapOutputSpec[]
  /**
   * The types its outputs actually carry, from the types wired into its inputs (null where nothing
   * is wired): Math gives the widest type wired in. Outputs it leaves out keep their declared type.
   */
  readonly outputTypes?: (inputs: Readonly<Record<string, PortType | null>>, params: Record<string, unknown>) => Partial<Record<string, PortType>>

  /**
   * Takes any number of extra inputs, added and removed on the node; each is `port`, labelled
   * `label(index, added)`: `index` among all the node's inputs, `added` among the added ones (both from 0).
   */
  readonly variadic?: { port: Omit<MapInputSpec, 'id' | 'label'>; label: (index: number, added: number) => string; addLabel: string }
  /** Draws on randomness: gets its own Seed setting, mixed with the graph's seed. */
  readonly seeded?: boolean
  /** The node a graph starts from / gives its result through. */
  readonly isEntry?: boolean
  readonly isOutput?: boolean
  /** Id of a registered inspector panel shown with the node's settings. */
  readonly inspector?: string
  /** What its result depends on beyond its settings and inputs (the content of a graph it runs), as text. */
  readonly dependsOn?: (params: Record<string, unknown>) => string
  /** How the node shows what it does on its own body (each part optional). */
  readonly look?: GraphNodeLook
  evaluate(io: IO): GraphNodeResult | Promise<GraphNodeResult>
  /** A short line under the node's title. */
  summarize?: (params: Record<string, unknown>, outputs: GraphNodeResult | null) => string
}

/** What a node draws on its own body. */
export interface GraphNodeLook {
  /** Output drawn as a picture on the node while it differs per cell (a Map, Shapes, a Float field…). */
  readonly picture?: string
  /** Output drawn faintly behind the node's body line (a Biome's tiles, a Tile, a Color). */
  readonly backdrop?: string
  /** The body lists the types wired in and the type given: for nodes whose result type follows their inputs. */
  readonly types?: boolean
}

/** A node as stored in a graph. */
export interface GraphNodeDoc {
  id: string
  kind: string
  params: Record<string, unknown>
}

/** A wire as stored: from an output (or `output.part`) to an input. */
export interface GraphEdgeDoc {
  id: string
  fromNodeId: string
  fromPort: string
  toNodeId: string
  toPort?: string
}

export interface GraphDoc {
  nodes: readonly GraphNodeDoc[]
  edges: readonly GraphEdgeDoc[]
}

/** Node param keys of an input's control value, its Code / Ramp mode, and its ramp. */
export const inlineKey = (portId: string) => `inline:${portId}`
export const modeKey = (portId: string) => `mode:${portId}`
export const rampKey = (portId: string) => `ramp:${portId}`
/** Node param key listing the ids of the extra inputs a node instance added. */
export const ADDED_INPUTS_KEY = '$inputs'
/** Node param key of a seeded node's own seed. */
export const NODE_SEED_KEY = '$seed'
/** Settings under this prefix are how the editor shows a node (folds, unfolded outputs): never part of what it computes. */
export const EDITOR_KEY_PREFIX = 'ui:'
export const SETTINGS_OPEN_KEY = 'ui:settingsOpen'
export const EXPANDED_OUTPUTS_KEY = 'ui:expanded'
/** The node is folded to its header (its other editor settings are kept for when it opens again). */
export const COLLAPSED_KEY = 'ui:collapsed'
/** Node param key listing the inputs unfolded into their parts (one socket per part). */
export const EXPANDED_INPUTS_KEY = 'ui:expandedIn'
/** Node param key listing the node's input and output port ids shown on a Subgraph node that runs this graph. */
export const EXPOSED_PORTS_KEY = '$exposed'
/** The port ids a node exposes to Subgraph nodes running its graph. */
export const exposedPorts = (params: Record<string, unknown>): string[] => stringList(params[EXPOSED_PORTS_KEY])
/** The id a Subgraph node gives an exposed port of a node inside its graph. */
export const exposedPortId = (nodeId: string, portId: string) => `${nodeId}/${portId}`

const stringList = (raw: unknown): string[] => (Array.isArray(raw) ? raw.filter((v): v is string => typeof v === 'string') : [])

/** A node instance's inputs for its settings: fixed, configured, then added ones. */
export function nodeInputs(def: GraphNodeSpec, params: Record<string, unknown>): MapInputSpec[] {
  const fixed = [...def.inputs, ...(def.inputsFor?.(params) ?? [])]
  if (!def.variadic) return fixed
  const { port, label } = def.variadic
  return [...fixed, ...stringList(params[ADDED_INPUTS_KEY]).map((id, i) => ({ ...port, id, label: label(fixed.length + i, i) }))]
}

/** A node instance's outputs for its settings. */
export const nodeOutputs = (def: GraphNodeSpec, params: Record<string, unknown>): MapOutputSpec[] => [
  ...def.outputs,
  ...(def.outputsFor?.(params) ?? [])
]

const SEED_FIELD: ExtensionParamField = {
  kind: 'number',
  id: NODE_SEED_KEY,
  label: 'Seed',
  min: 0,
  max: 100,
  step: 1,
  default: 0,
  group: 'Seed',
  hint: "This node's own seed, mixed with the graph's: change it for another variation"
}

/** All settings of a node for its current params, its own Seed included. */
export function nodeParamFields(def: GraphNodeSpec, params: Record<string, unknown>): ExtensionParamField[] {
  return [...(def.params ?? []), ...(def.paramsFor?.(params) ?? []), ...(def.seeded ? [SEED_FIELD] : [])]
}
