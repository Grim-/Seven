import { LogicNodeDef, dataIn, execIn, execOut, registerLogicNode, type LogicNodeIO } from '../../../../../extensions/logicBoards/nodes'
import { strOf } from '../../read'

class OnceNode extends LogicNodeDef {
  readonly id = 'logic_once'
  readonly label = 'Once'
  readonly groupId = 'logic'
  readonly subgroupId = 'guards'
  readonly icon = 'Sparkles'
  readonly tone = 'alert' as const
  readonly description = 'Fires First Time only once for Key; subsequent visits fire Already Ran.'
  readonly order = 405
  readonly inputs = [
    execIn(),
    dataIn('key', 'Once Key', 'string', { default: { kind: 'string', value: 'once_key' } })
  ]
  readonly outputs = [
    execOut('first', 'First Time'),
    execOut('already', 'Already Ran')
  ]

  execute(io: LogicNodeIO): void {
    const key = strOf(io.input('key')).trim() || `once:${io.nodeId}`
    const already = Boolean(io.env.services.getFlag(key))
    if (!already) io.env.services.setFlag(key, true)
    io.note(already ? `Once "${key}" → Already Ran` : `Once "${key}" → First Time`, already ? 'info' : 'pass')
    io.fire(already ? 'already' : 'first')
  }
}

registerLogicNode(new OnceNode(), 'builtin')
