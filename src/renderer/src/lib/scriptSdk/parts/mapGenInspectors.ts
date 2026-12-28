import { mapGenInspectorRegistry, registerMapGenInspector, type MapGenInspectorDef } from '../../../components/maps/generator/inspectors/registry'
import { scriptSdkParts } from '../scriptSdkParts'

scriptSdkParts.register(
  {
    id: 'mapGenInspectors',
    offer: (ownerId) => ({ registerMapGenInspector: (def: MapGenInspectorDef) => registerMapGenInspector(def, ownerId) }),
    clear: (ownerId) => void mapGenInspectorRegistry.unregisterByOwner(ownerId)
  },
  'builtin'
)
