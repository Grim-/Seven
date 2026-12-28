import { PaintMode, paintModeRegistry, registerPaintMode } from '../../../components/maps/tools/paintModes'
import { scriptSdkParts } from '../scriptSdkParts'

/** Paint's modes: how Paint and Erase put terrain down; each says which brush settings it uses. */
scriptSdkParts.register(
  {
    id: 'paintModes',
    offer: (ownerId) => ({ PaintMode, registerPaintMode: (mode: PaintMode) => registerPaintMode(mode, ownerId) }),
    clear: (ownerId) => void paintModeRegistry.unregisterByOwner(ownerId)
  },
  'builtin'
)
