import { LogicNodeDef, logicNodePlacementIssue, logicNodeRegistry, registerLogicNode } from '@shared/extensions/logicBoards/nodes'
import { noteFailure } from '../../../store/problems'
import { scriptSdkParts } from '../scriptSdkParts'

/** Typed Logic Board nodes. */
scriptSdkParts.register(
  {
    id: 'logicNodes',
    offer: (ownerId) => ({
      LogicNodeDef,
      registerLogicNode: (def: LogicNodeDef) => {
        const issue = logicNodePlacementIssue(def)
        if (issue) noteFailure('extensions', `Logic node from "${ownerId}" is listed under no known group`)(new Error(issue))
        return registerLogicNode(def, ownerId)
      }
    }),
    clear: (ownerId) => void logicNodeRegistry.unregisterByOwner(ownerId)
  },
  'builtin'
)
