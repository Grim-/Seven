import { LogicNodeDef, logicNodePlacementIssue, logicNodeRegistry, registerLogicNode, runOneOf, runPath, runTurn, waitFor } from '@shared/extensions/logicBoards/nodes'
import { CheckNodeDef } from '@shared/game/logicBoards/nodes/kinds/CheckNodeDef'
import { Choices, InputRows, NodeMemory } from '@shared/game/logicBoards/nodes/parts'
import { noteFailure } from '../../../store/problems'
import { scriptSdkParts } from '../scriptSdkParts'

/** Typed Logic Board nodes. */
scriptSdkParts.register(
  {
    id: 'logicNodes',
    offer: (ownerId) => ({
      LogicNodeDef,
      CheckNodeDef,
      Choices,
      InputRows,
      NodeMemory,
      runOneOf,
      runPath,
      runTurn,
      waitFor,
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
