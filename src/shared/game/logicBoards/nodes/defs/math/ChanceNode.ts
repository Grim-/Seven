import { LogicNodeDef, dataIn, dataOut, registerLogicNode, type LogicNodeIO } from '../../../../../extensions/logicBoards/nodes'
import { numberValue, type GraphNodeResult } from '../../../../../graphTypes'
import { numOf } from '../../read'

class ChanceNode extends LogicNodeDef {
  readonly id = 'logic_chance'
  readonly label = 'Chance'
  readonly groupId = 'math'
  readonly subgroupId = 'random'
  readonly icon = 'Percent'
  readonly tone = 'cyan' as const
  readonly description = 'Returns true with the given percentage probability (0–100).'
  readonly order = 223
  readonly inputs = [
    dataIn('percent', 'Percent', 'float', { default: numberValue('float', [50]), span: { min: 0, max: 100, step: 1 } })
  ]
  readonly outputs = [dataOut('hit', 'Hit', 'bool')]

  evaluateData(io: LogicNodeIO): GraphNodeResult {
    const pct = numOf(io.input('percent'), 50)
    return { hit: numberValue('bool', [io.env.random() * 100 < pct ? 1 : 0]) }
  }
}

registerLogicNode(new ChanceNode(), 'builtin')
