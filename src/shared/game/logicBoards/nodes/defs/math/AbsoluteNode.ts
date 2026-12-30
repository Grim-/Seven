import { LogicNodeDef, dataIn, dataOut, registerLogicNode, type LogicNodeIO } from '../../../../../extensions/logicBoards/nodes'
import { numberValue, type GraphNodeResult } from '../../../../../graphTypes'
import { numOf } from '../../read'

class AbsoluteNode extends LogicNodeDef {
  readonly id = 'logic_absolute'
  readonly label = 'Absolute'
  readonly groupId = 'math'
  readonly subgroupId = 'arithmetic'
  readonly icon = 'Calculator'
  readonly tone = 'cyan' as const
  readonly description = 'A number without its minus sign.'
  readonly order = 212
  readonly inputs = [dataIn('value', 'Value', 'float', { default: numberValue('float', [0]) })]
  readonly outputs = [dataOut('result', 'Result', 'float')]

  evaluateData(io: LogicNodeIO): GraphNodeResult {
    return { result: numberValue('float', [Math.abs(numOf(io.input('value')))]) }
  }
}

registerLogicNode(new AbsoluteNode(), 'builtin')
