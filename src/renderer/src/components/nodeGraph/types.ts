import type { ReactNode } from 'react'
import type { PortShape, PortTone } from '@shared/extensions/nodes/nodeDef'

export type GraphPortTone = PortTone
export type GraphPortShape = PortShape

export interface GraphPort {
  id: string
  label: string
  tone?: GraphPortTone
  /** Semantic flow role from the registered graph type (`'event'` vs `'data'`). */
  flow?: 'event' | 'data'
  /** Visual socket silhouette (`'flow'` chevron, `'value'` circle, `'collection'` diamond). */
  shape?: GraphPortShape
  /** Human-readable type name shown in socket tooltips and quiet wire-only tags. */
  typeLabel?: string
  /** Short unwired fallback note for tooltips (e.g. `'Default: 1.4'`, `'Optional'`). */
  defaultNote?: string
  /** Output port holds an ordered list of outgoing steps rendered as an inline draggable vertical grid. */
  ordered?: boolean
  /** Action label on an ordered port's quick-add button (defaults to `'Add step'`). */
  addStepLabel?: string
  /** When true, hovering this port shows a compact button to remove the dynamic pin (outputs and inputs). */
  removable?: boolean
  /** A sub-port of the port above it (e.g. the X of a vector output): drawn indented and smaller. */
  child?: boolean
  /** The port can unfold into sub-ports: a chevron beside its label toggles them (`onTogglePortExpand`). */
  expandable?: boolean
  expanded?: boolean
  /** Hover text explaining what the port takes or gives. */
  hint?: string
  /** Group heading drawn above the first input of each group (inputs only). */
  section?: string
  /** The input already has a value without a wire (a default): drawn faded while unwired, to show it needs none. */
  preset?: boolean
  /** A control drawn in the port's own row while nothing is wired into it (inputs only). */
  editor?: ReactNode
  /** False for non-socketed inline setting rows (e.g. choice/mode settings shown inside on-node tabs); default true. */
  wireable?: boolean
  /** Shown on nodes that run this graph (a Subgraph): a pin beside the label toggles it (`onTogglePortExposed`). */
  exposed?: boolean
}

export interface GraphFoldTab {
  id: string
  label: string
  /** Unwired ports currently living inside this tab (used for wire-drag highlighting and tab wire-drops). */
  ports?: readonly GraphPort[]
}

export interface GraphNodeItem<TData = unknown> {
  id: string
  title: string
  subtitle?: string
  badge?: string
  accentTone?: GraphPortTone
  x: number
  y: number
  width?: number
  height?: number
  /** Optional custom body height (defaults to NODE_BODY_BASE_HEIGHT; compact nodes like Sequence can use 0). */
  bodyHeight?: number
  /** When true, removes default inner padding on the node body so visual stage/image previews render edge-to-edge. */
  bodyFlush?: boolean
  /** Optional footer height for inline controls right on the node (e.g. "Open Sub-Graph"). */
  footerHeight?: number
  /**
   * When set, renders a real ghost `+` output row & right-edge `+` socket at the bottom of the outputs list.
   * Clicking it spawns + wires a new node; dragging it wires onto an existing node or spawns at the drop point!
   */
  addOutputLabel?: string
  /** When set, renders a ghost `+` row under the inputs; clicking it calls `onAddInput`. */
  addInputLabel?: string
  /** When set, renders a fold row above the inputs it folds (after `addInputLabel`); clicking it calls `onToggleFold`. */
  foldLabel?: string
  /** Tabs on the fold row, one group of folded inputs each (a node with many settings): clicking one calls `onPickFoldTab`. */
  foldTabs?: readonly GraphFoldTab[]
  /** The tab whose inputs show while unfolded. */
  foldTab?: string
  /** How many of `inputs` sit above the fold row (the rest are the folded ones). Default: all of them. */
  foldAt?: number
  foldOpen?: boolean
  /** Inputs folded away under the fold row: a wire dropped on that row offers the ones it can feed. */
  foldedInputs?: GraphPort[]
  isEntry?: boolean
  /** When true alongside non-wireable setting `inputs`, keeps the single top-left header flow input socket (Storyboards). */
  headerInput?: boolean
  /** Folded to its header: every wire meets the header's edge. */
  collapsed?: boolean
  /**
   * Optional explicit named input channels rendered on the left edge (symmetric with `outputs`).
   * - Omit (`undefined`) for single flow-in nodes (classic Storyboard top-left header socket).
   * - Pass `[]` for pure source/entry nodes that take no inputs (hides the input socket).
   * - Pass 1+ `GraphPort` items for explicit multi-channel input sockets (e.g. Base A / Overlay B).
   */
  inputs?: readonly GraphPort[]
  outputs: readonly GraphPort[]
  data: TData
}

export interface GraphEdgeItem {
  id: string
  fromNodeId: string
  fromPort: string
  toNodeId: string
  /** Optional target input port ID when the destination node defines named `inputs`. */
  toPort?: string
  label?: string
}

/** Something a node graph canvas takes when it is dragged in from outside (by its drag data type), dropped at a canvas point. */
export interface GraphCanvasDrop {
  type: string
  drop(data: string, at: { x: number; y: number }): void
}

/** Where a wire would go into a node not added yet. */
export interface NodeFit {
  /** The input's label. */
  into: string
  /** Lower suits the wire better (`WIRE_RANK`). */
  rank: number
}

/** The nodes a wire can go on to, for the add-node list. */
export interface NodeOffer {
  title: string
  /** Null when the node can't take the wire. */
  fit(template: GraphNodeTemplate): NodeFit | null
}

/** How a graph whose ports have types wires new and dropped nodes (`useGraphDocEditor` gives it). */
export interface GraphWiring {
  /** The nodes a wire from this output fits; null when what it carries isn't known. */
  offerFrom(nodeId: string, portId: string): NodeOffer | null
  /** The nodes that can go in the middle of this wire; null when what it carries isn't known. */
  offerBetween(edgeId: string): NodeOffer | null
  /** The ports a node of the graph would use in the middle of this wire; null when it can't go there. */
  insertPorts(edgeId: string, nodeId: string): { inPort: string; outPort: string } | null
  /** Moves a node and puts it in the middle of a wire, as one change. */
  insertNode(edgeId: string, nodeId: string, at: { x: number; y: number }): void
  /** Adds a new node in the middle of a wire, as one change. */
  addBetween(edgeId: string, template: GraphNodeTemplate, at: { x: number; y: number }): void
}

export interface GraphNodeTemplate {
  kind: string
  /** Its own id in the picker when several templates share a kind (one per graph property); the kind when not given. */
  id?: string
  /** Settings the node starts with (the property it gives). */
  params?: Record<string, unknown>
  group?: string
  groupOrder?: number
  subgroup?: string
  label: string
  description?: string
  tone?: GraphPortTone
  icon?: ReactNode
}
