import { LogicNodeDef, dataIn, dataOut, registerLogicNode, type LogicNodeIO } from '../../../../../extensions/logicBoards/nodes'
import { numberValue, type GraphNodeResult } from '../../../../../graphTypes'
import { numOf } from '../../read'

class ClampNode extends LogicNodeDef {
  readonly id = 'logic_clamp'
  readonly label = 'Clamp'
  readonly groupId = 'math'
  readonly subgroupId = 'arithmetic'
  readonly icon = 'Sliders'
  readonly tone = 'cyan' as const
  readonly description = 'Constrain a number between Min and Max.'
  readonly order = 210
  readonly inputs = [
    dataIn('value', 'Value', 'float', { default: numberValue('float', [0]) }),
    dataIn('min', 'Min', 'float', { default: numberValue('float', [0]) }),
    dataIn('max', 'Max', 'float', { default: numberValue('float', [100]) })
  ]
  readonly outputs = [dataOut('result', 'Result', 'float')]

  evaluateData(io: LogicNodeIO): GraphNodeResult {
    const v = numOf(io.input('value'), 0)
    const lo = numOf(io.input('min'), 0)
    const hi = numOf(io.input('max'), 100)
    return { result: numberValue('float', [Math.max(Math.min(lo, hi), Math.min(Math.max(lo, hi), v))]) }
  }
}

registerLogicNode(new ClampNode(), 'builtin')
