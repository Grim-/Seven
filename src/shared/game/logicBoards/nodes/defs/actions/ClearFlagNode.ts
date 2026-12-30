import { LogicNodeDef, execIn, execOut, registerLogicNode, type LogicNodeIO } from '../../../../../extensions/logicBoards/nodes'
import { FLAG_OF, flagKeyIn, tell } from '../../parts'
import { entityIdOf, strOf } from '../../read'

class ClearFlagNode extends LogicNodeDef {
  readonly id = 'logic_clear_flag'
  readonly label = 'Clear Flag'
  readonly groupId = 'actions'
  readonly subgroupId = 'world'
  readonly icon = 'FlagOff'
  readonly tone = 'ok' as const
  readonly description = 'Forgets a flag kept on the World Save, as if it had never been set. Also starts a Once, Cooldown, Gate or Shuffle over when given its key.'
  readonly order = 620.2
  readonly inputs = [execIn(), flagKeyIn('flag_name'), FLAG_OF]
  readonly outputs = [execOut()]

  execute(io: LogicNodeIO): void {
    const key = strOf(io.input('key')).trim()
    if (key) tell(io, io.env.services.setFlag(key, undefined, entityIdOf(io.input(FLAG_OF.id))))
    else {
      io.issue('Clear Flag has an empty Key')
      io.note('Skipped Clear Flag: empty key', 'fail')
    }
    io.fire('next')
  }
}

registerLogicNode(new ClearFlagNode(), 'builtin')
