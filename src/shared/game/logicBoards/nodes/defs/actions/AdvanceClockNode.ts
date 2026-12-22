import { LogicNodeDef, dataIn, execIn, execOut, registerLogicNode, type LogicNodeIO } from '../../../../../extensions/logicBoards/nodes'
import { numberValue } from '../../../../../graphTypes'
import { numOf } from '../../read'

class AdvanceClockNode extends LogicNodeDef {
  readonly id = 'logic_advance_clock'
  readonly label = 'Advance Clock'
  readonly groupId = 'actions'
  readonly subgroupId = 'world'
  readonly icon = 'Clock'
  readonly tone = 'ok' as const
  readonly description = 'Advance the World Almanac clock by Minutes.'
  readonly order = 622
  readonly inputs = [
    execIn(),
    dataIn('minutes', 'Minutes', 'int', { default: numberValue('int', [60]), span: { min: 1, max: 10080, step: 5 } })
  ]
  readonly outputs = [execOut()]

  execute(io: LogicNodeIO): void {
    io.note(io.env.services.advanceClock(Math.round(numOf(io.input('minutes'), 60))), 'pass')
    io.fire('next')
  }
}

registerLogicNode(new AdvanceClockNode(), 'builtin')
