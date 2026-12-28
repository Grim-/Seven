import { registerVfxNode, vfxNodeRegistry, type VfxNodeSpec } from '@shared/extensions/vfx/nodes'
import { scriptSdkParts } from '../scriptSdkParts'

scriptSdkParts.register(
  {
    id: 'vfxNodes',
    offer: (ownerId) => ({ registerVfxNode: (def: VfxNodeSpec) => registerVfxNode(def, ownerId) }),
    clear: (ownerId) => void vfxNodeRegistry.unregisterByOwner(ownerId)
  },
  'builtin'
)
