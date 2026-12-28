import { registerVfxScreenImpact, vfxScreenImpactRegistry, type VfxScreenImpactDef } from '../../../vfx/impacts/registry'
import { scriptSdkParts } from '../scriptSdkParts'

scriptSdkParts.register(
  {
    id: 'vfxScreenImpacts',
    offer: (ownerId) => ({ registerVfxScreenImpact: (def: VfxScreenImpactDef) => registerVfxScreenImpact(def, ownerId) }),
    clear: (ownerId) => void vfxScreenImpactRegistry.unregisterByOwner(ownerId)
  },
  'builtin'
)
