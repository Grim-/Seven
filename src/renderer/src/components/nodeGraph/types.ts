import type { ReactNode } from 'react'

export type GraphPortTone = 'default' | 'accent' | 'ok' | 'alert' | 'cyan' | 'sky' | 'purple' | 'orange' | 'teal' | 'pink'

export interface GraphPort {
  id: string
  label: string
  tone?: GraphPortTone
  /** Semantic flow role from the registered graph type (`'event'` vs `'data'`). */
  flow?: 'event' | 'data'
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
  /** Shown on nodes that run this graph (a Subgraph): a pin beside the label toggles it (`onTogglePortExposed`). */
  exposed?: boolean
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
  /** How many of `inputs` sit above the fold row (the rest are the folded ones). Default: all of them. */
  foldAt?: number
  foldOpen?: boolean
  /** Inputs folded away under the fold row: a wire dropped on that row offers the ones it can feed. */
  foldedInputs?: GraphPort[]
  isEntry?: boolean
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

export interface GraphNodeTemplate {
  kind: string
  group?: string
  groupOrder?: number
  subgroup?: string
  label: string
  description?: string
  tone?: GraphPortTone
  icon?: ReactNode
}
