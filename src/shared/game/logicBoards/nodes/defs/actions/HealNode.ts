import { LogicNodeDef, dataIn, dataOut, execIn, execOut, registerLogicNode, type LogicNodeIO } from '../../../../../extensions/logicBoards/nodes'
import { numberValue } from '../../../../../graphTypes'
import { entityIdOf, numOf } from '../../read'

class HealNode extends LogicNodeDef {
  readonly id = 'logic_heal'
  readonly label = 'Heal Entity'
  readonly groupId = 'actions'
  readonly subgroupId = 'characters'
  readonly icon = 'Heart'
  readonly tone = 'accent' as const
  readonly description = 'Restore HP to the wired Target entity.'
  readonly order = 502
  readonly inputs = [
    execIn(),
    dataIn('target', 'Target', 'entity', { wireOnly: true }),
    dataIn('amount', 'Amount', 'float', { default: numberValue('float', [15]), span: { min: 0, max: 999, step: 1 } })
  ]
  readonly outputs = [
    execOut(),
    dataOut('healed', 'Healed', 'float')
  ]

  execute(io: LogicNodeIO): void {
    const targetId = entityIdOf(io.input('target'))
    if (!targetId) {
      io.issue('Heal Entity requires a wired Target entity')
      io.note('Skipped Heal: Target is unwired', 'fail')
      io.fire('next', { healed: numberValue('float', [0]) })
      return
    }
    const res = io.env.services.heal(targetId, numOf(io.input('amount'), 15))
    io.note(res.summary, 'pass')
    io.fire('next', { healed: numberValue('float', [res.healed]) })
  }
}

registerLogicNode(new HealNode(), 'builtin')
