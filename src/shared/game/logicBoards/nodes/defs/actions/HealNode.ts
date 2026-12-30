import { LogicNodeDef, dataIn, dataOut, execIn, execOut, registerLogicNode, type LogicNodeIO } from '../../../../../extensions/logicBoards/nodes'
import { numberValue } from '../../../../../graphTypes'
import { healthMoved, ROLLS_IN, runPiecesOn, targetsIn, targetsOf } from '../../parts'
import { numOf } from '../../read'

class HealNode extends LogicNodeDef {
  readonly id = 'logic_heal'
  readonly label = 'Heal Entity'
  readonly groupId = 'actions'
  readonly subgroupId = 'characters'
  readonly icon = 'Heart'
  readonly tone = 'accent' as const
  readonly description = 'Gives Target, or everyone in a Group, health back. Healed is how much it was missing, at most Amount. Someone who is down stays down: revive them first.'
  readonly order = 502
  readonly pieces = ['action.heal']
  readonly inputs = [
    execIn(),
    targetsIn(),
    dataIn('amount', 'Amount', 'float', { default: numberValue('float', [15]), span: { min: 0, max: 999, step: 1 } }),
    ROLLS_IN
  ]
  readonly outputs = [
    execOut(),
    dataOut('healed', 'Healed', 'float', 'Of a Group: all of them together')
  ]

  execute(io: LogicNodeIO): void {
    const ran = runPiecesOn(io, targetsOf(io, this.label), () => ({ defs: [{ type: 'action.heal', amount: String(Math.abs(numOf(io.input('amount'), 15))) }] }))
    io.fire('next', { healed: numberValue('float', [healthMoved(ran)]) })
  }
}

registerLogicNode(new HealNode(), 'builtin')
