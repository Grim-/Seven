import { dataIn, dataOut, execIn, execOut, registerLogicNode, type LogicNodeIO } from '../../../../../extensions/logicBoards/nodes'
import { numberValue, type GraphNodeResult } from '../../../../../graphTypes'
import { CheckNodeDef } from '../../kinds/CheckNodeDef'
import { numOf } from '../../read'

class InRangeNode extends CheckNodeDef {
  protected readonly answer = 'result'
  readonly id = 'logic_in_range'
  readonly label = 'In Range'
  readonly groupId = 'logic'
  readonly subgroupId = 'compare'
  readonly icon = 'Ruler'
  readonly tone = 'cyan' as const
  readonly description = 'Runs Yes or No by whether Value is from Min to Max, both counted in. Result gives the same answer as a Bool.'
  readonly order = 240.5
  readonly inputs = [
    execIn(),
    dataIn('value', 'Value', 'float', { default: numberValue('float', [0]) }),
    dataIn('min', 'Min', 'float', { default: numberValue('float', [0]) }),
    dataIn('max', 'Max', 'float', { default: numberValue('float', [100]) })
  ]
  readonly outputs = [execOut('yes', 'Yes'), execOut('no', 'No'), dataOut('result', 'Result', 'bool')]

  evaluateData(io: LogicNodeIO): GraphNodeResult {
    const value = numOf(io.input('value'))
    const ends = [numOf(io.input('min')), numOf(io.input('max'), 100)]
    return { result: numberValue('bool', [value >= Math.min(...ends) && value <= Math.max(...ends) ? 1 : 0]) }
  }
}

registerLogicNode(new InRangeNode(), 'builtin')
