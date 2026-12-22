import { LogicNodeDef, dataIn, dataOut, execIn, execOut, registerLogicNode, type LogicNodeIO } from '../../../../../extensions/logicBoards/nodes'
import { numberValue } from '../../../../../graphTypes'
import { numOf, strOf } from '../../read'

class SpawnEntitiesNode extends LogicNodeDef {
  readonly id = 'logic_spawn_entity'
  readonly label = 'Spawn Entities'
  readonly groupId = 'actions'
  readonly subgroupId = 'maps'
  readonly icon = 'Skull'
  readonly tone = 'ok' as const
  readonly description = 'Spawn Count creatures at Position on Target Map and output the spawned Entity List.'
  readonly order = 610
  readonly inputs = [
    execIn(),
    dataIn('targetMap', 'Target Map', 'mapRef'),
    dataIn('position', 'Position', 'vec2', { default: numberValue('vec2', [0, 0]) }),
    dataIn('creature', 'Creature', 'creature'),
    dataIn('count', 'Count', 'int', { default: numberValue('int', [1]), span: { min: 1, max: 32, step: 1 } })
  ]
  readonly outputs = [
    execOut(),
    dataOut('spawned', 'Spawned', 'entityList')
  ]

  execute(io: LogicNodeIO): void {
    const targetMap = strOf(io.input('targetMap'), io.env.activeMapRef)
    const pos = io.input('position')
    const pt: [number, number] = [numOf(pos, io.env.position[0], 0), numOf(pos, io.env.position[1], 1)]
    const creature = strOf(io.input('creature'))
    const count = Math.max(1, Math.min(32, Math.round(numOf(io.input('count'), 1))))
    const res = io.env.services.spawnEntity(targetMap, pt, creature, count)
    io.note(res.summary, 'pass')
    io.fire('next', { spawned: { kind: 'entityList', ids: res.ids } })
  }
}

registerLogicNode(new SpawnEntitiesNode(), 'builtin')
