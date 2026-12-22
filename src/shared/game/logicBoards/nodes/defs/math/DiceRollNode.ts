import { LogicNodeDef, dataIn, dataOut, registerLogicNode, type LogicNodeIO } from '../../../../../extensions/logicBoards/nodes'
import { numberValue, type GraphNodeResult } from '../../../../../graphTypes'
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
  readonly inputs = [
    dataIn('formula', 'Formula', 'string', { default: { kind: 'string', value: '2d6' }, hint: '2d6+3' })
  ]
  readonly outputs = [
    dataOut('total', 'Total', 'int'),
    dataOut('maxRoll', 'Is Max', 'bool')
  ]

  evaluateData(io: LogicNodeIO): GraphNodeResult {
    const raw = strOf(io.input('formula'), '1d6').trim().toLowerCase()
    const m = /^(\d+)?d(\d+)([+-]\d+)?$/.exec(raw)
    if (!m) {
      const flat = Math.round(Number(raw) || 0)
      return { total: numberValue('int', [flat]), maxRoll: numberValue('bool', [0]) }
    }
    const count = Math.max(1, Math.min(50, Number(m[1] || 1)))
    const sides = Math.max(2, Math.min(1000, Number(m[2])))
    const mod = m[3] ? Number(m[3]) : 0
    let sum = 0
    for (let i = 0; i < count; i++) {
      sum += 1 + Math.floor(io.env.random() * sides)
    }
    return {
      total: numberValue('int', [sum + mod]),
      maxRoll: numberValue('bool', [sum === count * sides ? 1 : 0])
    }
  }
}

registerLogicNode(new DiceRollNode(), 'builtin')
