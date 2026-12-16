import { ExtensionRegistry, type RegisteredExtension } from '../registry'
import type { VfxPrefab } from '../../vfx/types'

export interface RegisteredVfxPrefab extends RegisteredExtension {
  readonly label: string
  readonly prefab: VfxPrefab
}

export const vfxPrefabRegistry = new ExtensionRegistry<RegisteredVfxPrefab>('vfx.prefabs')

export function registerVfxPrefab(prefab: VfxPrefab, ownerId?: string): () => void {
  return vfxPrefabRegistry.register(
    {
      id: prefab.id,
      label: prefab.name,
      prefab
    },
    ownerId
  )
}
