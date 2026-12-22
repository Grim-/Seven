import { LogicNodeDef, dataIn, dataOut, registerLogicNode, type LogicNodeIO } from '../../../../../extensions/logicBoards/nodes'
import { numberValue, type GraphNodeResult } from '../../../../../graphTypes'
import { strOf } from '../../read'

class FactionInfoNode extends LogicNodeDef {
  readonly id = 'logic_get_faction'
  readonly label = 'Faction Info'
  readonly groupId = 'info'
  readonly subgroupId = 'factions'
  readonly icon = 'Crown'
  readonly tone = 'ok' as const
  readonly description = 'Read a Faction power score and diplomatic stance.'
  readonly order = 322
  readonly inputs = [dataIn('faction', 'Faction', 'faction')]
  readonly outputs = [
    dataOut('power', 'Power', 'float'),
    dataOut('stance', 'Stance', 'stance')
  ]

  evaluateData(io: LogicNodeIO): GraphNodeResult {
    const f = strOf(io.input('faction'))
    const standing = io.env.services.getFactionStanding(f)
    return {
      power: numberValue('float', [standing.power]),
      stance: { kind: 'ref', refType: 'stance', id: standing.stance }
    }
  }
}

registerLogicNode(new FactionInfoNode(), 'builtin')
