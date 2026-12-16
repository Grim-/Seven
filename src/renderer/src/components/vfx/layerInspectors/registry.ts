import type { ComponentType } from 'react'
import type { VfxLayerDef } from '@shared/vfx'
import { ExtensionRegistry, type RegisteredExtension } from '@shared/extensions/registry'
import type { PatchVfxLayer } from './fields'

export interface VfxLayerInspectorProps {
  layer: VfxLayerDef
  patch: PatchVfxLayer
}

/**
 * The VFX Studio inspector body for one layer kind (`id` = the layer kind's id).
 * A kind without one gets the shared Trigger / Blend / Delay fields plus its `params` schema.
 */
export interface VfxLayerInspectorDef extends RegisteredExtension {
  readonly id: string
  readonly component: ComponentType<VfxLayerInspectorProps>
}

export const vfxLayerInspectorRegistry = new ExtensionRegistry<VfxLayerInspectorDef>('vfx.layerInspectors')

export function registerVfxLayerInspector(def: VfxLayerInspectorDef, ownerId?: string | null): () => void {
  return vfxLayerInspectorRegistry.register(def, ownerId ?? null)
}
