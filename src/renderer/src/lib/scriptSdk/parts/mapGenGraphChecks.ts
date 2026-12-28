import { mapGenGraphCheckRegistry, registerMapGenGraphCheck, type MapGenGraphCheckDef } from '../../../components/maps/generator/problems/registry'
import { scriptSdkParts } from '../scriptSdkParts'

scriptSdkParts.register(
  {
    id: 'mapGenGraphChecks',
    offer: (ownerId) => ({ registerMapGenGraphCheck: (def: MapGenGraphCheckDef) => registerMapGenGraphCheck(def, ownerId) }),
    clear: (ownerId) => void mapGenGraphCheckRegistry.unregisterByOwner(ownerId)
  },
  'builtin'
)
