import { LogicNodeDef, dataIn, execIn, execOut, registerLogicNode, type LogicNodeIO } from '../../../../../extensions/logicBoards/nodes'
import { tell } from '../../parts'
import { strOf } from '../../read'

/** What can be done to a spawner, and the `mode` the Control Spawner piece does it by. */
const ACTIONS = [
  { value: 'trigger', label: 'Spawn now', mode: 'spawnNow' },
  { value: 'enable', label: 'Enable', mode: 'activate' },
  { value: 'disable', label: 'Disable', mode: 'disable' },
  { value: 'reset', label: 'Reset', mode: 'reset' }
] as const

class ControlSpawnerNode extends LogicNodeDef {
  readonly id = 'logic_control_spawner'
  readonly label = 'Control Spawner'
  readonly groupId = 'actions'
  readonly subgroupId = 'maps'
  readonly icon = 'Skull'
  readonly tone = 'ok' as const
  readonly description = 'Makes a spawner spawn now, turns it on or off, or resets it so it can spawn again.'
  readonly order = 611
  readonly pieces = ['world.controlSpawner']
  readonly inputs = [
    execIn(),
    dataIn('targetMap', 'Target Map', 'mapRef', { hint: 'For a spawner given by its id alone; one that is picked brings its map' }),
    dataIn('spawnerId', 'Spawner', 'string', {
      default: { kind: 'string', value: '' },
      setting: { kind: 'worldSpawner', default: '', description: 'Which spawner on a world map.' }
    }),
    dataIn('action', 'Action', 'string', {
      default: { kind: 'string', value: 'trigger' },
      choices: ACTIONS.map(({ value, label }) => ({ value, label }))
    })
  ]
  readonly outputs = [execOut()]

  execute(io: LogicNodeIO): void {
    const spawner = strOf(io.input('spawnerId')).trim()
    const wanted = strOf(io.input('action'), 'trigger')
    const action = ACTIONS.find((a) => a.value === wanted)
    if (!spawner) io.issue(`${this.label} has no Spawner picked`)
    else if (!action) io.issue(`${this.label} cannot "${wanted}" a spawner`)
    else tell(io, io.env.services.controlSpawner(strOf(io.input('targetMap'), io.env.activeMapRef), spawner, action.mode))
    io.fire('next')
  }
}

registerLogicNode(new ControlSpawnerNode(), 'builtin')
