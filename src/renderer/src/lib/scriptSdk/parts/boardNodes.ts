import { BoardNodeDef, boardNodeRegistry, registerBoardNode, type BoardNodeSpec } from '@shared/extensions/nodes/registry'
import { scriptSdkParts } from '../scriptSdkParts'

scriptSdkParts.register(
  {
    id: 'boardNodes',
    offer: (ownerId) => ({
      BoardNodeDef,
      registerGraphNode: (def: BoardNodeSpec) => registerBoardNode(def, ownerId),
      /** The engine runs a node's step; here it does nothing, so one node file loads in both. */
      registerRunNode: () => () => undefined
    }),
    clear: (ownerId) => void boardNodeRegistry.unregisterByOwner(ownerId)
  },
  'builtin'
)
