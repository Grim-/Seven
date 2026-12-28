import { VfxBehaviorDef, registerParticleBehavior, vfxBehaviorRegistry, type ParticleBehavior } from '@shared/vfx/behaviors/registry'
import { scriptSdkParts } from '../scriptSdkParts'

scriptSdkParts.register(
  {
    id: 'vfxBehaviors',
    offer: (ownerId) => ({ VfxBehaviorDef, registerVfxBehavior: (def: ParticleBehavior) => registerParticleBehavior(def, ownerId) }),
    clear: (ownerId) => void vfxBehaviorRegistry.unregisterByOwner(ownerId)
  },
  'builtin'
)
