import { BrushShapeDef, brushShapeRegistry, registerBrushShape } from '@shared/extensions/brushes'
import { scriptSdkParts } from '../scriptSdkParts'

scriptSdkParts.register(
  {
    id: 'brushes',
    offer: (ownerId) => ({ BrushShapeDef, registerBrushShape: (shape: BrushShapeDef) => registerBrushShape(shape, ownerId) }),
    clear: (ownerId) => void brushShapeRegistry.unregisterByOwner(ownerId)
  },
  'builtin'
)
