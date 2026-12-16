import { ExtensionRegistry, type RegisteredExtension } from '@shared/extensions/registry'

export interface VfxScreenImpactDef extends RegisteredExtension {
  readonly label: string
  readonly group?: string
  readonly description?: string
}

export const vfxScreenImpactRegistry = new ExtensionRegistry<VfxScreenImpactDef>('vfx.impacts')

export function registerVfxScreenImpact(def: VfxScreenImpactDef, ownerId?: string): () => void {
  return vfxScreenImpactRegistry.register(def, ownerId)
}

const BUILTIN_IMPACTS: readonly VfxScreenImpactDef[] = [
  { id: 'shake_light', label: 'Shake (Light)', group: 'Camera', order: 10 },
  { id: 'shake_heavy', label: 'Shake (Heavy)', group: 'Camera', order: 20 },
  { id: 'zoom_punch', label: 'Zoom Punch', group: 'Camera', order: 30 },
  { id: 'flash_white', label: 'White Flash', group: 'Screen', order: 40 },
  { id: 'flash_red', label: 'Crimson Hit', group: 'Screen', order: 50 },
  { id: 'lightning', label: 'Lightning Flash', group: 'Screen', order: 60 },
  { id: 'chromatic_hit', label: 'Chromatic Hit', group: 'Screen', order: 70 }
]

for (const impact of BUILTIN_IMPACTS) {
  vfxScreenImpactRegistry.register(impact, 'builtin')
}
