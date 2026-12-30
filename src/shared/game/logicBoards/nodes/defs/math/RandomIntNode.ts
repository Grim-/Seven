import { LogicNodeDef, dataIn, dataOut, registerLogicNode, type LogicNodeIO } from '../../../../../extensions/logicBoards/nodes'
import { numberValue, type GraphNodeResult } from '../../../../../graphTypes'
import { numOf } from '../../read'

class RandomIntNode extends LogicNodeDef {
  readonly id = 'logic_random_int'
  readonly label = 'Random Int'
  readonly groupId = 'math'
  readonly subgroupId = 'random'
  readonly icon = 'Dices'
  readonly tone = 'cyan' as const
  readonly description = 'Generate a random whole integer between Min and Max (inclusive).'
  readonly order = 221
  readonly rolls = true
  readonly inputs = [
    dataIn('min', 'Min', 'int', { default: numberValue('int', [1]), span: { min: -1000, max: 1000, step: 1 } }),
    dataIn('max', 'Max', 'int', { default: numberValue('int', [6]), span: { min: -1000, max: 1000, step: 1 } })
  ]
  readonly outputs = [dataOut('value', 'Value', 'int')]

  evaluateData(io: LogicNodeIO): GraphNodeResult {
    const lo = Math.round(numOf(io.input('min'), 1))
    const hi = Math.round(numOf(io.input('max'), 6))
    const a = Math.min(lo, hi)
    const b = Math.max(lo, hi)
    return { value: numberValue('int', [a + Math.floor(io.env.random() * (b - a + 1))]) }
  }
}

registerLogicNode(new RandomIntNode(), 'builtin')
