import { LogicNodeDef, dataIn, dataOut, registerLogicNode, type LogicNodeIO } from '../../../../../extensions/logicBoards/nodes'
import { numberValue, type GraphNodeResult } from '../../../../../graphTypes'
import { entityIdOf, strOf } from '../../read'

class GetStatNode extends LogicNodeDef {
  readonly id = 'logic_get_stat'
  readonly label = 'Get Stat'
  readonly groupId = 'info'
  readonly subgroupId = 'characters'
  readonly icon = 'Gauge'
  readonly tone = 'accent' as const
  readonly description = 'Read a numeric stat or skill value from any Target entity.'
  readonly order = 312
  readonly inputs = [
    dataIn('target', 'Target', 'entity', { wireOnly: true }),
    dataIn('stat', 'Stat', 'stat', { default: { kind: 'ref', refType: 'stat', id: 'strength' } })
  ]
  readonly outputs = [dataOut('value', 'Value', 'float')]

  evaluateData(io: LogicNodeIO): GraphNodeResult {
    const id = entityIdOf(io.input('target'))
    const stat = strOf(io.input('stat'))
    return { value: numberValue('float', [id && stat ? io.env.services.getStat(id, stat) : 0]) }
  }
}

registerLogicNode(new GetStatNode(), 'builtin')
