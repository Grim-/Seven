import { LogicNodeDef, dataOut, registerLogicNode, type LogicNodeIO } from '../../../../../extensions/logicBoards/nodes'
import type { GraphNodeResult } from '../../../../../graphTypes'

class GetPlayerNode extends LogicNodeDef {
  readonly id = 'logic_get_player'
  readonly label = 'Get Player'
  readonly groupId = 'info'
  readonly subgroupId = 'characters'
  readonly icon = 'User'
  readonly tone = 'accent' as const
  readonly description = 'Explicitly outputs the active Player entity (use only when you specifically want the Player instead of Root.Triggerer).'
  readonly order = 301
  readonly outputs = [dataOut('entity', 'Player', 'entity')]

  evaluateData(io: LogicNodeIO): GraphNodeResult {
    return { entity: io.env.services.getPlayer() }
  }
}

registerLogicNode(new GetPlayerNode(), 'builtin')
