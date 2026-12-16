import type { GraphInputSpec, GraphNodeDef, GraphNodeIO, GraphNodeResult, GraphOutputSpec } from '../../graphTypes'
import { ExtensionRegistry } from '../registry'

/**
 * A node a map graph can use. Each built-in one is a subclass in its own file under
 * `src/shared/mapGen/nodes/defs/` that ends with `registerMapNode(new TheNode())`; dropping in a file
 * adds the node. Modules and `<SEVEN_HOME>/extensions/` add their own the same way through the editor
 * extension SDK (`sdk.MapNodeDef`, `sdk.registerMapGenNode`).
 */
export abstract class MapNodeDef implements GraphNodeDef {
  abstract readonly id: string
  abstract readonly label: string
  abstract readonly inputs: readonly GraphInputSpec[]
  abstract readonly outputs: readonly GraphOutputSpec[]
  abstract evaluate(io: GraphNodeIO): GraphNodeResult | Promise<GraphNodeResult>
}

/** Every node a map graph can use: built-in ones from folder discovery, and those Modules add. */
export const mapNodeRegistry = new ExtensionRegistry<GraphNodeDef>('mapNodes')

export function registerMapNode(def: GraphNodeDef, ownerId?: string | null): () => void {
  return mapNodeRegistry.register(def, ownerId ?? null)
}
