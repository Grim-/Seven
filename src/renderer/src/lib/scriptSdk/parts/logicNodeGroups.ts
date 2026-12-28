import { logicNodeGroupRegistry, registerLogicNodeGroup, type LogicNodeGroup } from '@shared/extensions/logicBoards/nodes'
import { scriptSdkParts } from '../scriptSdkParts'

/** Logic Board node picker groups; a module's nodes name one by `groupId`. */
scriptSdkParts.register(
  {
    id: 'logicNodeGroups',
    offer: (ownerId) => ({ registerLogicNodeGroup: (group: LogicNodeGroup) => registerLogicNodeGroup(group, ownerId) }),
    clear: (ownerId) => void logicNodeGroupRegistry.unregisterByOwner(ownerId)
  },
  'builtin'
)
