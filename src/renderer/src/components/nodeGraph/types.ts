import type { ReactNode } from 'react'

export type GraphPortTone = 'default' | 'accent' | 'ok' | 'alert' | 'cyan'

export interface GraphPort {
  id: string
  label: string
  tone?: GraphPortTone
  /** When true, hovering this output port shows a compact button to remove the dynamic pin. */
  removable?: boolean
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
  isEntry?: boolean
  outputs: readonly GraphPort[]
  data: TData
}

export interface GraphEdgeItem {
  id: string
  fromNodeId: string
  fromPort: string
  toNodeId: string
  label?: string
}

export interface GraphNodeTemplate {
  kind: string
  group?: string
  subgroup?: string
  label: string
  description?: string
  tone?: GraphPortTone
  icon?: ReactNode
}
