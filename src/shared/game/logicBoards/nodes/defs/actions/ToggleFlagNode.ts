import { LogicNodeDef, execIn, execOut, registerLogicNode, type LogicNodeIO } from '../../../../../extensions/logicBoards/nodes'
import { FLAG_OF, flagKeyIn, tell } from '../../parts'
import { entityIdOf, strOf } from '../../read'

class ToggleFlagNode extends LogicNodeDef {
  readonly id = 'logic_toggle_flag'
  readonly label = 'Toggle Flag'
  readonly groupId = 'actions'
  readonly subgroupId = 'world'
  readonly icon = 'ToggleLeft'
  readonly tone = 'ok' as const
  readonly description = 'Turns a flag on when it is off and off when it is on, and runs the way it went. A flag never saved is off.'
  readonly order = 620.3
  readonly inputs = [execIn(), flagKeyIn('lever'), FLAG_OF]
  readonly outputs = [execOut('on', 'Turned On'), execOut('off', 'Turned Off')]

  execute(io: LogicNodeIO): void {
    const key = strOf(io.input('key')).trim()
    if (!key) {
      io.issue(`${this.label} has an empty Key`)
      return
    }
    const of = entityIdOf(io.input(FLAG_OF.id))
    const on = !io.env.services.getFlag(key, of)
    tell(io, io.env.services.setFlag(key, on, of))
    io.fire(on ? 'on' : 'off')
  }
}

registerLogicNode(new ToggleFlagNode(), 'builtin')
