import { ExtensionRegistry, type RegisteredExtension } from '../registry'
import type { ExtensionParamField } from '../paramSchema'
import type { ExportFields } from '../../game/storyboards/exports'

export type GraphNodePortTone = 'default' | 'accent' | 'ok' | 'alert' | 'cyan'

export interface GraphNodePortSpec {
  id: string
  label: string
  tone?: GraphNodePortTone
  removable?: boolean
}

export interface GraphNodeDef extends RegisteredExtension {
  readonly label: string
  /** Which graph editor hosts this node (e.g. 'storyboard', 'vfx', or a custom Module graph). */
  readonly graphScope: string
  /** Spawn menu group / category (e.g. 'composite' | 'decorator' | 'condition' | 'leaf' | 'Custom'). */
  readonly group: string
  /** Optional subgroup inside the spawn menu. */
  readonly subgroup?: string
  readonly description?: string
  /** Lucide icon name rendered via `NamedIcon`. */
  readonly icon?: string
  readonly tone?: GraphNodePortTone
  /** Storyboard-specific: true when this node takes over the visual stage. */
  readonly stage?: boolean
  /** Storyboard-specific: true when this node pauses for interactive screen input. */
  readonly waitsForScreen?: boolean
  readonly outputs: readonly GraphNodePortSpec[]
  readonly getOutputs?: (data: Record<string, unknown>) => GraphNodePortSpec[]
  readonly defaultData: Record<string, unknown>
  /** Declarative parameter schema rendered automatically by `ExtensionSchemaInspector`. */
  readonly params?: readonly ExtensionParamField[]
  readonly getSubtitle?: (data: Record<string, unknown>) => string | undefined
  readonly exports?: ExportFields
}

export const graphNodeRegistry = new ExtensionRegistry<GraphNodeDef>('graph.nodes')

export function registerGraphNode(def: GraphNodeDef, ownerId?: string): () => void {
  return graphNodeRegistry.register(def, ownerId)
}

export function resolveGraphNode(id: string): GraphNodeDef | null {
  return graphNodeRegistry.get(id) ?? null
}
