import { LogicNodeDef, dataIn, dataOut, execIn, execOut, registerLogicNode, type LogicNodeIO } from '../../../../../extensions/logicBoards/nodes'
import { numberValue } from '../../../../../graphTypes'
import { entityIdOf, numOf, strOf } from '../../read'

class DealDamageNode extends LogicNodeDef {
  readonly id = 'logic_deal_damage'
  readonly label = 'Deal Damage'
  readonly groupId = 'actions'
  readonly subgroupId = 'characters'
  readonly icon = 'Swords'
  readonly tone = 'accent' as const
  readonly description = 'Deal Amount of Damage Type to the wired Target entity. Wire Root.Triggerer for reusable traps.'
  readonly order = 501
  readonly inputs = [
    execIn(),
    dataIn('target', 'Target', 'entity', { wireOnly: true, hint: 'Wire Root.Triggerer, ForEach.Entity, or Get Player' }),
    dataIn('amount', 'Amount', 'float', { default: numberValue('float', [10]), span: { min: 0, max: 999, step: 1 } }),
    dataIn('type', 'Damage Type', 'damageType', { default: { kind: 'ref', refType: 'damageType', id: 'physical' } })
  ]
  readonly outputs = [
    execOut(),
    dataOut('dealt', 'Dealt', 'float')
  ]

  execute(io: LogicNodeIO): void {
    const targetId = entityIdOf(io.input('target'))
    if (!targetId) {
      io.issue('Deal Damage requires a wired Target entity')
      io.note('Skipped Deal Damage: Target is unwired', 'fail')
      io.fire('next', { dealt: numberValue('float', [0]) })
      return
    }
    const amount = numOf(io.input('amount'), 10)
    const damageType = strOf(io.input('type'), 'physical') || 'physical'
    const res = io.env.services.dealDamage(targetId, amount, damageType)
    io.note(res.summary, 'pass')
    io.fire('next', { dealt: numberValue('float', [res.dealt]) })
  }
}

registerLogicNode(new DealDamageNode(), 'builtin')
