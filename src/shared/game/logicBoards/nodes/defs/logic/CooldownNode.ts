import { LogicNodeDef, dataIn, execIn, execOut, registerLogicNode, type LogicNodeIO } from '../../../../../extensions/logicBoards/nodes'
import { numberValue } from '../../../../../graphTypes'
import { strOf } from '../../read'

class CooldownNode extends LogicNodeDef {
  readonly id = 'logic_cooldown'
  readonly label = 'Cooldown'
  readonly groupId = 'logic'
  readonly subgroupId = 'guards'
  readonly icon = 'Clock'
  readonly tone = 'alert' as const
  readonly description = 'Prevents re-running until Minutes have elapsed on the World Clock.'
  readonly order = 406
  readonly inputs = [
    execIn(),
    dataIn('key', 'Cooldown Key', 'string', { default: { kind: 'string', value: 'cooldown_key' } }),
    dataIn('minutes', 'Minutes', 'int', { default: numberValue('int', [60]), span: { min: 1, max: 10080, step: 5 } })
  ]
  readonly outputs = [
    execOut('ready', 'Ready'),
    execOut('cooling', 'On Cooldown')
  ]

  execute(io: LogicNodeIO): void {
    const key = strOf(io.input('key')).trim() || `cd:${io.nodeId}`
    const cooling = Boolean(io.env.services.getFlag(key))
    io.note(cooling ? `Cooldown "${key}" → On Cooldown` : `Cooldown "${key}" → Ready`, cooling ? 'fail' : 'pass')
    io.fire(cooling ? 'cooling' : 'ready')
  }
}

registerLogicNode(new CooldownNode(), 'builtin')
