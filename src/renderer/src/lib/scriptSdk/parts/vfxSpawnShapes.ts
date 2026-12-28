import { VfxSpawnShapeDef, registerSpawnShape, vfxSpawnShapeRegistry, type SpawnShape } from '@shared/vfx/shapes/registry'
import { scriptSdkParts } from '../scriptSdkParts'

scriptSdkParts.register(
  {
    id: 'vfxSpawnShapes',
    offer: (ownerId) => ({ VfxSpawnShapeDef, registerVfxSpawnShape: (def: SpawnShape) => registerSpawnShape(def, ownerId) }),
    clear: (ownerId) => void vfxSpawnShapeRegistry.unregisterByOwner(ownerId)
  },
  'builtin'
)
