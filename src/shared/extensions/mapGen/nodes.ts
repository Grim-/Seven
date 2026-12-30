import type { MapInputSpec, MapNodeSpec, GraphNodeIO, GraphNodePasses, GraphNodeResult, MapOutputSpec } from '../../graphTypes'
import type { MapRef } from '../../mapGen/mapRef'
import type { MapGraph } from '../../mapGraphs'
import { ExtensionRegistry } from '../registry'

export interface MapRefIssue {
  key: string
  nodeId: string
  severity: 'error' | 'warning'
  kind: 'node' | 'biome' | 'tile' | 'subgraph' | 'image'
  ref: string
  message: string
}

export interface MapNodeHooks {
  /** Freezes self-reads to `prior` when `graph` is applied onto a map it reads. */
  freezeReads?(params: Record<string, unknown>, readsTarget: (ref: MapRef) => boolean, prior: MapGraph | undefined): Record<string, unknown>
  /** Reports missing vault assets or subgraphs referenced by this node's parameters; `wired` says whether an input has a wire. */
  validateRefs?(nodeId: string, params: Record<string, unknown>, wired: (port: string) => boolean, hasAsset?: (id: string) => boolean): MapRefIssue[]
}

export type RegisteredMapNodeSpec = MapNodeSpec & MapNodeHooks

/**
 * A node a map graph can use. Each built-in one is a subclass in its own file under
 * `src/shared/mapGen/nodes/defs/` that ends with `registerMapNode(new TheNode())`; dropping in a file
 * adds the node. Modules and `<SEVEN_HOME>/extensions/` add their own the same way through the editor
 * extension SDK (`sdk.MapNodeDef`, `sdk.registerMapGenNode`).
 */
export abstract class MapNodeDef implements RegisteredMapNodeSpec {
  abstract readonly id: string
  abstract readonly label: string
  abstract readonly inputs: readonly MapInputSpec[]
  abstract readonly outputs: readonly MapOutputSpec[]
  abstract evaluate(io: GraphNodeIO): GraphNodeResult | Promise<GraphNodeResult>
}

/** A map node whose result reads all of the map, worked out a part at a time (`GraphNodeSpec.passes`) instead of by `evaluate`. */
export abstract class MapPassesNodeDef implements RegisteredMapNodeSpec {
  abstract readonly id: string
  abstract readonly label: string
  abstract readonly inputs: readonly MapInputSpec[]
  abstract readonly outputs: readonly MapOutputSpec[]
  abstract readonly passes: GraphNodePasses<GraphNodeIO, unknown>
}

/** Every node a map graph can use: built-in ones from folder discovery, and those Modules add. */
export const mapNodeRegistry = new ExtensionRegistry<RegisteredMapNodeSpec>('mapNodes')

export function registerMapNode(def: RegisteredMapNodeSpec, ownerId?: string | null): () => void {
  return mapNodeRegistry.register(def, ownerId ?? null)
}
