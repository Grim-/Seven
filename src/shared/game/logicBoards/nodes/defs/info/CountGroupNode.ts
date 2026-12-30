import { LogicNodeDef, dataIn, dataOut, registerLogicNode, type LogicNodeIO } from '../../../../../extensions/logicBoards/nodes'
import { numberValue, type GraphNodeResult } from '../../../../../graphTypes'
import { groupOf } from '../../read'

class CountGroupNode extends LogicNodeDef {
  readonly id = 'logic_count_group'
  readonly label = 'Count Group'
  readonly groupId = 'info'
  readonly subgroupId = 'groups'
  readonly icon = 'Hash'
  readonly tone = 'accent' as const
  readonly description = 'How many are in a Group.'
  readonly order = 305
  readonly inputs = [dataIn('list', 'Group', 'entityList', { wireOnly: true })]
  readonly outputs = [dataOut('count', 'Count', 'int'), dataOut('any', 'Anyone', 'bool', 'True when there is at least one')]

  evaluateData(io: LogicNodeIO): GraphNodeResult {
    const count = groupOf(io.input('list')).length
    return { count: numberValue('int', [count]), any: numberValue('bool', [count ? 1 : 0]) }
  }
}

registerLogicNode(new CountGroupNode(), 'builtin')
