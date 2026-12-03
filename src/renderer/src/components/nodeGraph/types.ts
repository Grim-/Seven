import type { ReactNode } from 'react'

export type GraphPortTone = 'default' | 'accent' | 'ok' | 'alert' | 'cyan'

export interface GraphPort {
  id: string
  label: string
  tone?: GraphPortTone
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
  isEntry?: boolean
  outputs: GraphPort[]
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
  label: string
  description?: string
  tone?: GraphPortTone
  icon?: ReactNode
}
