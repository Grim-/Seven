import type { GraphNodeIOBase, GraphNodeResult, GraphNodeSpec, MapInputSpec, MapOutputSpec } from '../../graphTypes'
import type { VfxPrefab } from '../../vfx/types'
import { ExtensionRegistry } from '../registry'

/** What a VFX node is given while it runs (a VFX graph has no grid). */
export type VfxNodeIO = GraphNodeIOBase

/** A VFX graph node: its ports, and what it adds to the prefab the graph gives. */
export interface VfxNodeSpec extends GraphNodeSpec<VfxNodeIO> {
  /** Adds what it gave the graph's result (its config) to the prefab being made. */
  addTo?(prefab: VfxPrefab, config: Readonly<Record<string, unknown>>): void
}

/**
 * A node a VFX graph can use. Each built-in one is a subclass in its own file under
 * `src/shared/vfx/nodes/defs/` that ends with `registerVfxNode(new TheNode())`.
 */
export abstract class VfxNodeDef implements VfxNodeSpec {
  abstract readonly id: string
  abstract readonly label: string
  abstract readonly inputs: readonly MapInputSpec[]
  abstract readonly outputs: readonly MapOutputSpec[]
  abstract evaluate(io: VfxNodeIO): GraphNodeResult | Promise<GraphNodeResult>
}

/** Every node a VFX graph can use: built-in ones from folder discovery, and those Modules add. */
export const vfxNodeRegistry = new ExtensionRegistry<VfxNodeSpec>('vfxNodes')

export function registerVfxNode(def: VfxNodeSpec, ownerId?: string | null): () => void {
  return vfxNodeRegistry.register(def, ownerId ?? null)
}
