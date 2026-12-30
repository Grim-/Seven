import { LogicNodeDef, dataIn, dataOut, registerLogicNode, type LogicNodeIO } from '../../../../../extensions/logicBoards/nodes'
import { numberValue, type GraphNodeResult } from '../../../../../graphTypes'
import { rollDiceFormula } from '../../../../../graphTypes/dice'
import { strOf } from '../../read'

class DiceRollNode extends LogicNodeDef {
  readonly id = 'logic_dice_roll'
  readonly label = 'Dice Roll'
  readonly groupId = 'math'
  readonly subgroupId = 'random'
  readonly icon = 'Dices'
  readonly tone = 'cyan' as const
  readonly description = 'Roll a dice expression (e.g. 2d6+3) and output the integer total.'
  readonly order = 222
  readonly rolls = true
  readonly inputs = [
    dataIn('formula', 'Formula', 'dice', { default: { kind: 'dice', formula: '2d6' }, hint: '2d6+3' })
  ]
  readonly outputs = [
    dataOut('total', 'Total', 'int', 'Total rolled value'),
    dataOut('maxRoll', 'Rolled Max', 'bool', 'True when every die rolled its highest face')
  ]

  evaluateData(io: LogicNodeIO): GraphNodeResult {
    const inp = io.input('formula')
    const raw = inp?.kind === 'dice' ? inp.formula : strOf(inp, '1d6')
    const rolled = rollDiceFormula(raw, io.env.random)
    return {
      total: numberValue('int', [rolled.total]),
      maxRoll: numberValue('bool', [rolled.maxRoll ? 1 : 0])
    }
  }
}

registerLogicNode(new DiceRollNode(), 'builtin')
