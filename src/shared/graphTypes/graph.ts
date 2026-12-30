import type { NodeDef, PortSpec } from '../extensions/nodes/nodeDef'
import type { ExtensionParamField } from '../extensions/paramSchema'
import type { ParamSpec } from '../game/core/params'
import type { GraphEnv, GridSize } from './evaluate'
import type { MapGraphEnv } from './mapGraphKind'
import type { PortType } from './types'
import type { GraphValue } from './values'
import type { GraphProperty } from './properties'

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
   * The placeholder when it follows from the graph (a node's Size: the map's). Setting the control back to it empties the
   * input again, so it goes on following the graph.
   */
  placeholderIn?: (graph: GraphDoc & Partial<GridSize>) => GraphValue | undefined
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
  /**
   * Takes a thing at its own size for the node to put somewhere (a stamp, a map piece): given as it is. Any other input
   * given a grid of its own reads it over the map, from the map's top-left cell.
   */
  ownSize?: boolean
  /** Its text is the name of a flag on the World Save: what a graph holds here is offered wherever its flags are picked. */
  flagKey?: boolean
  /** Edited on the node in this game param's own editor, in place of its type's control. */
  setting?: ParamSpec
  span?: { min: number; max: number; step?: number }
  /** Heading the input is listed under on the node; on a node with many settings, the tab. */
  section?: string
  /** One of the settings people change most: listed first, on the node's Common tab when it has tabs. */
  common?: boolean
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
  /** A property of the graph: what the caller gave it, else its default; null when it has neither or there is no such property. */
  property(id: string): GraphValue | null
  nodeId: string
  /** The graph's seed, mixed with the node's own when it has one. */
  seed: number
  /** The run's environment (a calling graph's inputs, the graphs it runs inside). */
  env: E
  /** Says what went wrong or was left out, shown on the node. */
  issue(message: string): void
}

/**
 * What a map node is given while it runs: the grid its per-cell values are laid over, too. A run may work out only part
 * of the map (a window): `width` × `height` is that part, at `column`, `row` of a map `extent` in size, and every grid
 * a node gives is that part's size. Whatever a node works out from where a cell is (noise, gradients, stamps) reads
 * the cell's place in the whole map.
 */
export interface GraphNodeIO extends GraphNodeIOBase<MapGraphEnv> {
  width: number
  height: number
  column: number
  row: number
  extent: { width: number; height: number }
  /** The part of the map the nodes after it take from it: its part less how far past a cell it reads its own inputs. */
  asked: GridArea
  /** The part of a map `width` × `height` this run works out: a starting node, before the map's size is known, works out its own part. */
  area(width: number, height: number): GridArea
}

/** A part of a grid: its top-left cell and size. */
export interface GridArea {
  column: number
  row: number
  columns: number
  rows: number
}

/** A node's inputs as read over an area. */
export interface AreaReading {
  input(id: string): GraphValue | null
}

/** A node's inputs worked out over an area of the grid alone (cells of the whole grid), as it is given them. */
export type AreaInputs = (area: GridArea) => Promise<AreaReading>

/**
 * How a node whose result reads all of the grid works it out a part at a time: `gather` goes over the grid (reading its
 * inputs an area at a time with `read`) keeping only what its result needs from all of it, and `give` works out its
 * outputs over the part `io` is laid over from that. What `gather` kept is kept for every part asked of the same inputs.
 */
export interface GraphNodePasses<IO, S> {
  gather(io: IO, read: AreaInputs): Promise<S>
  give(io: IO, gathered: S, read: AreaInputs): GraphNodeResult | Promise<GraphNodeResult>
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
  /** Extra inputs / outputs that depend on the current settings (and, for outputs, on the graph the node is in). */
  readonly inputsFor?: (params: Record<string, unknown>) => readonly MapInputSpec[]
  readonly outputsFor?: (params: Record<string, unknown>, graph?: GraphDoc) => readonly MapOutputSpec[]
  /** The node's title in `graph` when it has its own (a Value node bound to a property: the property's name). */
  readonly titleFor?: (params: Record<string, unknown>, graph?: GraphDoc) => string | undefined
  /**
   * A Value node of this type: it holds one value of it. Bound to a graph property of that type (its `PROPERTY_PARAM`)
   * it is named after the property and gives the property's value; a property dragged onto the canvas places one.
   */
  readonly valueType?: string
  /** A Value node: the value it holds with these settings, as its type's control stores it (a property made from it starts at it); undefined while it holds its input's default. */
  readonly heldValue?: (params: Record<string, unknown>) => unknown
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
  /** A starting node given a value by whatever runs its graph (`GraphEnv.given`): that value's type. The graph takes it. */
  readonly takes?: PortType
  readonly isOutput?: boolean
  /** Id of a registered inspector panel shown with the node's settings. */
  readonly inspector?: string
  /** True when, with these settings, it reads what only the host running it has (pictures, stored maps, saved graphs): it can't run away from it (in a worker, for a thumbnail). */
  readonly needsHost?: (params: Record<string, unknown>) => boolean
  /** What its result depends on beyond its settings and inputs (the content of a graph it runs), as text. */
  readonly dependsOn?: (params: Record<string, unknown>) => string
  /**
   * For a graph laid over a grid: how many cells past a cell its result there reads its inputs (a blur of radius 2: 2);
   * left out, 0; endless when its result anywhere can depend on its inputs everywhere (keep largest, a distance field, a
   * total). A run of part of the grid works its inputs out that much further out (all of them, for endless). `wired` says
   * whether an input has a wire.
   */
  readonly reach?: (params: Record<string, unknown>, wired: (port: string) => boolean) => number
  /**
   * For a graph laid over a grid: false when, with these settings, its outputs are not laid over the grid but are things of
   * their own size (a stamp, a field of its own Size): they are worked out whole and passed on as they are. Left out, true.
   */
  readonly placed?: (params: Record<string, unknown>, wired: (port: string) => boolean) => boolean
  /**
   * For a graph laid over a grid: how it works out a result that reads all of the grid without holding it (keep largest,
   * fill holes, a total). Given, `evaluate` is not run: the runner runs `passes` with the node's own part as its `io`.
   */
  readonly passes?: GraphNodePasses<IO, unknown>
  /** For a graph laid over a grid, a starting node: the whole grid's size with these inputs (a run may work out only part of it). */
  extent?(io: IO): { width: number; height: number }
  /** How the node shows what it does on its own body (each part optional). */
  readonly look?: GraphNodeLook
  /** Its outputs from its inputs; left out, it gives `passes`. */
  evaluate?(io: IO): GraphNodeResult | Promise<GraphNodeResult>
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
  /** Its settings, set by whatever runs it and given inside it by the Value nodes bound to them. */
  properties?: readonly GraphProperty[]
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
/** The settings tab a node with many settings shows. */
export const SETTINGS_TAB_KEY = 'ui:settingsTab'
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

/** The ids of the extra inputs a node instance added. */
export const addedInputs = (params: Record<string, unknown>): string[] => stringList(params[ADDED_INPUTS_KEY])

/** A node instance's inputs for its settings: fixed, configured, then added ones. */
export function nodeInputs(def: GraphNodeSpec, params: Record<string, unknown>): MapInputSpec[] {
  const fixed = [...def.inputs, ...(def.inputsFor?.(params) ?? [])]
  if (!def.variadic) return fixed
  const { port, label } = def.variadic
  return [...fixed, ...addedInputs(params).map((id, i) => ({ ...port, id, label: label(fixed.length + i, i) }))]
}

/** A node instance's outputs for its settings. */
export const nodeOutputs = (def: GraphNodeSpec, params: Record<string, unknown>, graph?: GraphDoc): MapOutputSpec[] => [
  ...def.outputs,
  ...(def.outputsFor?.(params, graph) ?? [])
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
