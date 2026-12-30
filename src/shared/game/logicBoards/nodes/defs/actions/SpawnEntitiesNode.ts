import { LogicNodeDef, dataIn, dataOut, execIn, execOut, registerLogicNode, type LogicNodeIO } from '../../../../../extensions/logicBoards/nodes'
import { numberValue } from '../../../../../graphTypes'
import { tell } from '../../parts'
import { numOf, strOf } from '../../read'

class SpawnEntitiesNode extends LogicNodeDef {
  readonly id = 'logic_spawn_entity'
  readonly label = 'Spawn Entities'
  readonly groupId = 'actions'
  readonly subgroupId = 'maps'
  readonly icon = 'Skull'
  readonly tone = 'ok' as const
  readonly description = 'Puts Count of a Creature on Target Map from Position on, side by side. Spawned is who came.'
  readonly order = 610
  readonly pieces = ['world.spawn']
  readonly inputs = [
    execIn(),
    dataIn('targetMap', 'Target Map', 'mapRef'),
    dataIn('position', 'Position', 'vec2', { optional: true, hint: 'The tile they appear on; left out, where this happened' }),
    dataIn('creature', 'Creature', 'creature'),
    dataIn('count', 'Count', 'int', { default: numberValue('int', [1]), span: { min: 1, max: 32, step: 1 } }),
    dataIn('faction', 'Faction', 'faction', { optional: true, hint: 'Whose side they are on; left out, their own' })
  ]
  readonly outputs = [
    execOut(),
    dataOut('spawned', 'Spawned', 'entityList')
  ]

  execute(io: LogicNodeIO): void {
    const pos = io.input('position')
    const { ids } = tell(
      io,
      io.env.services.spawnEntity({
        map: strOf(io.input('targetMap'), io.env.activeMapRef),
        position: [numOf(pos, io.env.position[0], 0), numOf(pos, io.env.position[1], 1)],
        creature: strOf(io.input('creature')),
        count: Math.max(1, Math.min(32, Math.round(numOf(io.input('count'), 1)))),
        faction: strOf(io.input('faction'))
      })
    )
    io.fire('next', { spawned: { kind: 'entityList', ids } })
  }
}

registerLogicNode(new SpawnEntitiesNode(), 'builtin')
