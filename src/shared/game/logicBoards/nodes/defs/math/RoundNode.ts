import { LogicNodeDef, dataIn, dataOut, registerLogicNode, type LogicNodeIO } from '../../../../../extensions/logicBoards/nodes'
import { numberValue, type GraphNodeResult } from '../../../../../graphTypes'
import { Choices, type Choice } from '../../parts'
import { numOf } from '../../read'

const WAY = new Choices<Choice & { round(n: number): number }>('way', 'Way', [
  { value: 'nearest', label: 'Nearest', round: Math.round },
  { value: 'up', label: 'Up', round: Math.ceil },
  { value: 'down', label: 'Down', round: Math.floor }
])

class RoundNode extends LogicNodeDef {
  readonly id = 'logic_round'
  readonly label = 'Round'
  readonly groupId = 'math'
  readonly subgroupId = 'arithmetic'
  readonly icon = 'Calculator'
  readonly tone = 'cyan' as const
  readonly description = 'Rounds a number to a whole one: to the nearest, up or down.'
  readonly order = 211
  readonly inputs = [dataIn('value', 'Value', 'float', { default: numberValue('float', [0]) }), WAY.input]
  readonly outputs = [dataOut('result', 'Result', 'int')]

  evaluateData(io: LogicNodeIO): GraphNodeResult {
    const value = numOf(io.input('value'))
    return { result: numberValue('int', [WAY.picked(io)?.round(value) ?? value]) }
  }
}

registerLogicNode(new RoundNode(), 'builtin')
