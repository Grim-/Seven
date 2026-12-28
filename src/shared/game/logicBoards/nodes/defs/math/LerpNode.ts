import { LogicNodeDef, dataIn, dataOut, registerLogicNode, type LogicNodeIO } from '../../../../../extensions/logicBoards/nodes'
import { numberValue, type GraphNodeResult } from '../../../../../graphTypes'
import { numOf } from '../../read'

class LerpNode extends LogicNodeDef {
  readonly id = 'logic_lerp'
  readonly label = 'Blend (Lerp)'
  readonly groupId = 'math'
  readonly subgroupId = 'arithmetic'
  readonly icon = 'TrendingUp'
  readonly tone = 'cyan' as const
  readonly description = 'Smoothly blend from From to To by Mix (0 = From, 1 = To).'
  readonly order = 211
  readonly inputs = [
    dataIn('a', 'From', 'float', { default: numberValue('float', [0]) }),
    dataIn('b', 'To', 'float', { default: numberValue('float', [10]) }),
    dataIn('t', 'Mix', 'float', { default: numberValue('float', [0.5]), span: { min: 0, max: 1, step: 0.01 }, hint: '0 gives From, 1 gives To, 0.5 gives halfway' })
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
