import { dataIn, dataOut, execIn, execOut, registerLogicNode, type LogicNodeIO } from '../../../../../extensions/logicBoards/nodes'
import { numberValue, type GraphNodeResult } from '../../../../../graphTypes'
import { CheckNodeDef } from '../../kinds/CheckNodeDef'
import { numOf } from '../../read'

class ChanceNode extends CheckNodeDef {
  protected readonly answer = 'hit'
  readonly id = 'logic_chance'
  readonly label = 'Chance'
  readonly groupId = 'math'
  readonly subgroupId = 'random'
  readonly icon = 'Percent'
  readonly tone = 'cyan' as const
  readonly description = 'Runs Yes that percentage of the time (0–100) and No the rest. Hit gives the same answer as a Bool.'
  readonly order = 223
  readonly pieces = ['action.chance']
  readonly rolls = true
  readonly conditions = ['chance']
  readonly inputs = [
    execIn(),
    dataIn('percent', 'Percent', 'float', { default: numberValue('float', [50]), span: { min: 0, max: 100, step: 1 } })
  ]
  readonly outputs = [execOut('yes', 'Yes'), execOut('no', 'No'), dataOut('hit', 'Hit', 'bool')]

  evaluateData(io: LogicNodeIO): GraphNodeResult {
    const rolled = io.env.random() * 100 < numOf(io.input('percent'), 50)
    return { hit: numberValue('bool', [(io.env.services.simulatedCheck?.() ?? rolled) ? 1 : 0]) }
  }
}

registerLogicNode(new ChanceNode(), 'builtin')
