import { LogicNodeDef, dataOut, registerLogicNode, type LogicNodeIO } from '../../../../../extensions/logicBoards/nodes'
import { valuePart, type GraphNodeResult } from '../../../../../graphTypes'
import { entityValue } from '../../read'

class GetPlayerNode extends LogicNodeDef {
  readonly id = 'logic_get_player'
  readonly label = 'Get Player'
  readonly groupId = 'info'
  readonly subgroupId = 'characters'
  readonly icon = 'User'
  readonly tone = 'accent' as const
  readonly description = 'The Player and the Map they are on (use only when you specifically want the Player instead of whoever triggered the board).'
  readonly order = 301
  readonly outputs = [dataOut('entity', 'Player', 'entity'), dataOut('map', 'Map', 'mapRef', 'The map the player is on')]

  evaluateData(io: LogicNodeIO): GraphNodeResult {
    const player = io.env.services.getPlayer()
    const entity = player.kind === 'entity' ? { ...player, ...entityValue(io, player.id) } : player
    const map = valuePart(entity, 'map')
    return { entity, ...(map ? { map } : {}) }
  }
}

registerLogicNode(new GetPlayerNode(), 'builtin')
