import { VfxMotionDriverDef, registerMotionDriver, vfxMotionRegistry, type MotionDriver } from '@shared/vfx/motion/registry'
import { scriptSdkParts } from '../scriptSdkParts'

scriptSdkParts.register(
  {
    id: 'vfxMotionDrivers',
    offer: (ownerId) => ({ VfxMotionDriverDef, registerVfxMotionDriver: (def: MotionDriver) => registerMotionDriver(def, ownerId) }),
    clear: (ownerId) => void vfxMotionRegistry.unregisterByOwner(ownerId)
  },
  'builtin'
)
