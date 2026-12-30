import { LogicNodeDef, dataIn, dataOut, registerLogicNode, type LogicNodeIO } from '../../../../../extensions/logicBoards/nodes'
import { numberValue, type GraphNodeResult } from '../../../../../graphTypes'
import { numOf } from '../../read'

class RandomFloatNode extends LogicNodeDef {
  readonly id = 'logic_random_float'
  readonly label = 'Random Float'
  readonly groupId = 'math'
  readonly subgroupId = 'random'
  readonly icon = 'Dices'
  readonly tone = 'cyan' as const
  readonly description = 'Generate a random decimal between Min and Max.'
  readonly order = 220
  readonly rolls = true
  readonly inputs = [
    dataIn('min', 'Min', 'float', { default: numberValue('float', [0]), span: { min: -1000, max: 1000, step: 0.1 } }),
    dataIn('max', 'Max', 'float', { default: numberValue('float', [1]), span: { min: -1000, max: 1000, step: 0.1 } })
  ]
  readonly outputs = [dataOut('value', 'Value', 'float')]

  evaluateData(io: LogicNodeIO): GraphNodeResult {
    const lo = numOf(io.input('min'), 0)
    const hi = numOf(io.input('max'), 1)
    const a = Math.min(lo, hi)
    const b = Math.max(lo, hi)
    return { value: numberValue('float', [a + io.env.random() * (b - a)]) }
  }
}

registerLogicNode(new RandomFloatNode(), 'builtin')
