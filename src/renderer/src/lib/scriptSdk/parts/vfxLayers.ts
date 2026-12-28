import { VfxLayerNode } from '@shared/vfx/nodes'
import { VfxLayerNodeDef, registerLayerFactory, vfxLayerRegistry, type VfxLayerSpec } from '../../../vfx/layers/registry'
import { scriptSdkParts } from '../scriptSdkParts'

scriptSdkParts.register(
  {
    id: 'vfxLayers',
    offer: (ownerId) => ({
      VfxLayerDefExt: VfxLayerNodeDef,
      VfxLayerNodeDef,
      registerVfxLayer: (def: VfxLayerSpec) => registerLayerFactory(def, ownerId),
      /** Graph node of a layer kind (its ports and the layer config it writes); `registerVfxLayer` gives its runtime. */
      VfxLayerNode
    }),
    clear: (ownerId) => void vfxLayerRegistry.unregisterByOwner(ownerId)
  },
  'builtin'
)
