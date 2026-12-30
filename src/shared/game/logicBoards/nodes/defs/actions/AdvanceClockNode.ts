import { LogicNodeDef, dataIn, execIn, execOut, registerLogicNode, type LogicNodeIO } from '../../../../../extensions/logicBoards/nodes'
import { numberValue } from '../../../../../graphTypes'
import { tell } from '../../parts'
import { numOf } from '../../read'

class AdvanceClockNode extends LogicNodeDef {
  readonly id = 'logic_advance_clock'
  readonly label = 'Advance Clock'
  readonly groupId = 'actions'
  readonly subgroupId = 'world'
  readonly icon = 'Clock'
  readonly tone = 'ok' as const
  readonly description = 'Moves the World’s clock on by Minutes: buffs run down, and whatever waits for a time happens.'
  readonly order = 622
  readonly inputs = [
    execIn(),
    dataIn('minutes', 'Minutes', 'int', { default: numberValue('int', [60]), span: { min: 1, max: 10080, step: 5 } })
  ]
  readonly outputs = [execOut()]

  execute(io: LogicNodeIO): void {
    tell(io, io.env.services.advanceClock(Math.max(1, Math.round(numOf(io.input('minutes'), 60)))))
    io.fire('next')
  }
}

registerLogicNode(new AdvanceClockNode(), 'builtin')
