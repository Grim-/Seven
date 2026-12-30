import { LogicNodeDef, dataIn, dataOut, execIn, execOut, registerLogicNode, type LogicNodeIO } from '../../../../../extensions/logicBoards/nodes'
import { numberValue } from '../../../../../graphTypes'
import { NodeMemory } from '../../parts'
import { numOf } from '../../read'

const MEMORY = new NodeMemory('cooldown', 'Cooldown Key')

class CooldownNode extends LogicNodeDef {
  readonly id = 'logic_cooldown'
  readonly label = 'Cooldown'
  readonly groupId = 'logic'
  readonly subgroupId = 'guards'
  readonly icon = 'Clock'
  readonly tone = 'alert' as const
  readonly description =
    'Runs Ready, then On Cooldown until Minutes have passed on the World Clock. Nodes given the same Cooldown Key share it; a flag of that name set to true holds it until it is cleared.'
  readonly order = 406
  readonly inputs = [
    execIn(),
    MEMORY.input,
    dataIn('minutes', 'Minutes', 'int', { default: numberValue('int', [60]), span: { min: 1, max: 10080, step: 5 } })
  ]
  readonly outputs = [
    execOut('ready', 'Ready'),
    execOut('cooling', 'On Cooldown'),
    dataOut('left', 'Minutes Left', 'int', '0 when it was ready')
  ]

  execute(io: LogicNodeIO): void {
    const minutes = Math.max(0, numOf(io.input('minutes'), 60))
    const started = MEMORY.read(io)
    const now = io.env.services.clockMinutes()
    if (now === null) io.issue('Cooldown: this world has no clock, so its Minutes never pass')

    const held = started === true
    // A clock set back past the start begins the wait again rather than making it longer.
    const left = typeof started === 'number' ? Math.min(minutes, started + minutes - (now ?? started)) : 0
    const cooling = held || left > 0
    if (!cooling) MEMORY.keep(io, now ?? 0)
    io.note(cooling ? `Cooldown → On Cooldown${held ? '' : ` (${Math.ceil(left)}m left)`}` : 'Cooldown → Ready', cooling ? 'fail' : 'pass')
    io.fire(cooling ? 'cooling' : 'ready', { left: numberValue('int', [Math.max(0, Math.ceil(left))]) })
  }
}

registerLogicNode(new CooldownNode(), 'builtin')
