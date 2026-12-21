import { ExtensionRegistry, type RegisteredExtension } from '@shared/extensions/registry'
import type { Point2D } from '../canvasEditor'
import type { GraphEdgeItem, GraphNodeItem } from './types'

/**
 * Pluggable auto-layout strategy for `NodeGraphEditor`.
 * Register built-in or extension strategies via `registerGraphLayout(...)` — zero branching in `autoLayoutGraph`.
 */
export interface GraphLayoutStrategy extends RegisteredExtension {
  readonly id: string
  readonly label: string
  readonly description?: string
  layout<T>(
    nodes: readonly GraphNodeItem<T>[],
    edges: readonly GraphEdgeItem[],
    entryNodeId?: string
  ): Record<string, Point2D>
}

export const graphLayoutRegistry = new ExtensionRegistry<GraphLayoutStrategy>('graphLayouts')

export function registerGraphLayout(strategy: GraphLayoutStrategy, ownerId?: string | null): () => void {
  return graphLayoutRegistry.register(strategy, ownerId ?? null)
}
