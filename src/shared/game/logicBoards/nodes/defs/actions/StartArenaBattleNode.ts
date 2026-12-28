import { LogicNodeDef, dataIn, dataOut, execIn, execOut, registerLogicNode, type LogicNodeIO } from '../../../../../extensions/logicBoards/nodes'
import { numberValue } from '../../../../../graphTypes'
import { numOf, strOf } from '../../read'

class StartArenaBattleNode extends LogicNodeDef {
  readonly id = 'logic_start_arena_battle'
  readonly label = 'Start Arena Battle'
  readonly groupId = 'actions'
  readonly subgroupId = 'encounters'
  readonly icon = 'Swords'
  readonly tone = 'alert' as const
  readonly description =
    'Launches a procedural Arena Battle using any .maprecipe and fires On Victory or On Defeat exec outputs when the fight concludes.'
  readonly order = 615
  readonly inputs = [
    execIn(),
    dataIn('enemies', 'Enemies', 'entityList', { optional: true, hint: 'Optional wired group to fight; otherwise spawns challengers.' }),
    dataIn('creature', 'Opponent Type', 'creature', { optional: true, common: true, section: 'Common', hint: 'Creature type to spawn when Enemies is unwired' }),
    dataIn('count', 'Count', 'int', { common: true, section: 'Common', default: numberValue('int', [1]), span: { min: 1, max: 6, step: 1 } }),
    dataIn('arenaRecipe', 'Arena Recipe', 'mapGraph', { optional: true, section: 'Arena', default: { kind: 'ref', refType: 'mapGraph', id: 'builtin:arena:colosseum' } }),
    dataIn('floor', 'Floor / Round', 'int', { optional: true, section: 'Arena', default: numberValue('int', [1]), span: { min: 1, max: 999, step: 1 } }),
    dataIn('title', 'Arena Title', 'string', { optional: true, section: 'Arena', default: { kind: 'string', value: '' } }),
    dataIn('seed', 'Seed', 'int', { optional: true, section: 'Arena', default: numberValue('int', [0]), span: { min: 0, max: 999999, step: 1 } })
  ]
  readonly outputs = [
    execOut('onVictory', 'On Victory'),
    execOut('onDefeat', 'On Defeat'),
    execOut('failed', 'Failed'),
    dataOut('floorOut', 'Floor', 'int'),
    dataOut('xp', 'XP Awarded', 'int'),
    dataOut('gold', 'Gold Awarded', 'int')
  ]

  execute(io: LogicNodeIO): void {
    const enemiesVal = io.input('enemies')
    const enemies =
      enemiesVal?.kind === 'entityList'
        ? enemiesVal.ids
        : enemiesVal?.kind === 'entity' && enemiesVal.id
          ? [enemiesVal.id]
          : undefined
    const creatureId = strOf(io.input('creature')) || undefined
    const count = Math.max(1, Math.min(6, Math.round(numOf(io.input('count'), 1))))
    const arenaRecipe = strOf(io.input('arenaRecipe'))
    const seedVal = io.input('seed')
    const seed = seedVal ? Math.round(numOf(seedVal, 0)) : undefined
    const floorVal = io.input('floor')
    const floor = floorVal ? Math.max(1, Math.round(numOf(floorVal, 1))) : 1
    const title = strOf(io.input('title')) || undefined
    const res = io.env.services.startArenaBattle({
      nodeId: io.nodeId,
      enemies,
      creatureId,
      count,
      arenaRecipe,
      seed,
      floor,
      title
    })
    io.note(res.summary, res.ok ? 'pass' : 'fail')
    if (!res.ok) {
      io.fire('failed', { floorOut: numberValue('int', [floor]), xp: numberValue('int', [0]), gold: numberValue('int', [0]) })
    } else if (res.dryRun) {
      // In Dry-Run Test Bench, simulate Victory continuation so the author can preview downstream wiring
      io.fire('onVictory', { floorOut: numberValue('int', [floor]), xp: numberValue('int', [50 * floor]), gold: numberValue('int', [25 * floor]) })
    }
    // In live Play, execution suspends here until the battle resolves, then resumes from `onVictory` or `onDefeat`.
  }
}

registerLogicNode(new StartArenaBattleNode(), 'builtin')
