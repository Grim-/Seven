import { LogicNodeDef, dataOut, registerLogicNode, type LogicNodeIO } from '../../../../../extensions/logicBoards/nodes'
import type { GraphNodeResult } from '../../../../../graphTypes'

class GetActiveMapNode extends LogicNodeDef {
  readonly id = 'logic_get_active_map'
  readonly label = 'Get Active Map'
  readonly groupId = 'info'
  readonly subgroupId = 'maps'
  readonly icon = 'Map'
  readonly tone = 'ok' as const
  readonly description = 'The map this board runs on: the one it was triggered on, else the World’s main map. For the player’s map, use the Map output of Get Player.'
  readonly order = 320
  readonly outputs = [dataOut('map', 'Active Map', 'mapRef')]

  evaluateData(io: LogicNodeIO): GraphNodeResult {
    return { map: { kind: 'ref', refType: 'mapRef', id: io.env.activeMapRef } }
  }
}

registerLogicNode(new GetActiveMapNode(), 'builtin')
