import { LogicNodeDef, dataIn, execIn, execOut, registerLogicNode, type LogicNodeIO } from '../../../../../extensions/logicBoards/nodes'
import { strOf } from '../../read'

class ControlSpawnerNode extends LogicNodeDef {
  readonly id = 'logic_control_spawner'
  readonly label = 'Control Spawner'
  readonly groupId = 'actions'
  readonly subgroupId = 'maps'
  readonly icon = 'Skull'
  readonly tone = 'ok' as const
  readonly description = 'Trigger, enable, disable, or reset a named Map Spawner on Target Map.'
  readonly order = 611
  readonly inputs = [
    execIn(),
    dataIn('targetMap', 'Target Map', 'mapRef'),
    dataIn('spawnerId', 'Spawner ID', 'string', { default: { kind: 'string', value: '' } }),
    dataIn('action', 'Action', 'string', {
      default: { kind: 'string', value: 'trigger' },
      choices: [
        { value: 'trigger', label: 'Trigger' },
        { value: 'enable', label: 'Enable' },
        { value: 'disable', label: 'Disable' }
      ]
    })
  ]
  readonly outputs = [execOut()]

  execute(io: LogicNodeIO): void {
    const targetMap = strOf(io.input('targetMap'), io.env.activeMapRef)
    io.note(io.env.services.controlSpawner(targetMap, strOf(io.input('spawnerId')), strOf(io.input('action'), 'trigger')), 'pass')
    io.fire('next')
  }
}

registerLogicNode(new ControlSpawnerNode(), 'builtin')
