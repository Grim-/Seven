import { LogicNodeDef, dataIn, dataOut, execIn, execOut, registerLogicNode, type LogicNodeIO } from '../../../../../extensions/logicBoards/nodes'
import { numberValue } from '../../../../../graphTypes'
import { healthMoved, ROLLS_IN, runPiecesOn, targetsIn, targetsOf } from '../../parts'
import { numOf, strOf } from '../../read'

class DealDamageNode extends LogicNodeDef {
  readonly id = 'logic_deal_damage'
  readonly label = 'Deal Damage'
  readonly groupId = 'actions'
  readonly subgroupId = 'characters'
  readonly icon = 'Swords'
  readonly tone = 'accent' as const
  readonly description = 'Damages Target: a character, anything on a map with health, or everyone in a Group. Dealt is what got through its resistances.'
  readonly order = 501
  readonly pieces = ['action.damage']
  readonly inputs = [
    execIn(),
    targetsIn('On Trigger’s Triggerer, Get Player, or a Group such as Get Party: then each of them is hurt'),
    dataIn('amount', 'Amount', 'float', { default: numberValue('float', [10]), span: { min: 0, max: 999, step: 1 } }),
    dataIn('type', 'Damage Type', 'damageType', { default: { kind: 'ref', refType: 'damageType', id: 'physical' } }),
    dataIn('times', 'Times', 'int', { optional: true, default: numberValue('int', [1]), span: { min: 1, max: 20, step: 1 }, hint: 'How many hits of Amount' }),
    ROLLS_IN
  ]
  readonly outputs = [
    execOut(),
    dataOut('dealt', 'Dealt', 'float', 'Of a Group: to all of them together')
  ]

  execute(io: LogicNodeIO): void {
    const ran = runPiecesOn(io, targetsOf(io, this.label), () => ({
      defs: [{
        type: 'action.damage',
        amount: String(Math.abs(numOf(io.input('amount'), 10))),
        damageType: strOf(io.input('type'), 'physical') || 'physical',
        times: Math.max(1, Math.round(numOf(io.input('times'), 1)))
      }]
    }))
    io.fire('next', { dealt: numberValue('float', [healthMoved(ran)]) })
  }
}

registerLogicNode(new DealDamageNode(), 'builtin')
