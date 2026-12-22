import { LogicNodeDef, dataIn, dataOut, registerLogicNode, type LogicNodeIO } from '../../../../../extensions/logicBoards/nodes'
import { numberValue, type GraphNodeResult } from '../../../../../graphTypes'
import { numOf } from '../../read'

class LerpNode extends LogicNodeDef {
  readonly id = 'logic_lerp'
  readonly label = 'Lerp'
  readonly groupId = 'math'
  readonly subgroupId = 'arithmetic'
  readonly icon = 'TrendingUp'
  readonly tone = 'cyan' as const
  readonly description = 'Linearly interpolate from A to B by T (0..1).'
  readonly order = 211
  readonly inputs = [
    dataIn('a', 'A', 'float', { default: numberValue('float', [0]) }),
    dataIn('b', 'B', 'float', { default: numberValue('float', [10]) }),
    dataIn('t', 'T', 'float', { default: numberValue('float', [0.5]), span: { min: 0, max: 1, step: 0.01 } })
  ]
  readonly outputs = [dataOut('result', 'Result', 'float')]

  evaluateData(io: LogicNodeIO): GraphNodeResult {
    const a = numOf(io.input('a'), 0)
    const b = numOf(io.input('b'), 10)
    const t = numOf(io.input('t'), 0.5)
    return { result: numberValue('float', [a + (b - a) * t]) }
  }
}

registerLogicNode(new LerpNode(), 'builtin')
