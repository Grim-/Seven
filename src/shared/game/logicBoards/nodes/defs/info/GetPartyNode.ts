import { LogicNodeDef, dataOut, registerLogicNode, type LogicNodeIO } from '../../../../../extensions/logicBoards/nodes'
import type { GraphNodeResult } from '../../../../../graphTypes'

class GetPartyNode extends LogicNodeDef {
  readonly id = 'logic_get_party'
  readonly label = 'Get Party'
  readonly groupId = 'info'
  readonly subgroupId = 'characters'
  readonly icon = 'Users'
  readonly tone = 'accent' as const
  readonly description = 'Outputs all characters currently in the active party as an Entity List.'
  readonly order = 302
  readonly outputs = [dataOut('entities', 'Party', 'entityList')]

  evaluateData(io: LogicNodeIO): GraphNodeResult {
    return { entities: io.env.services.getParty() }
  }
}

registerLogicNode(new GetPartyNode(), 'builtin')
