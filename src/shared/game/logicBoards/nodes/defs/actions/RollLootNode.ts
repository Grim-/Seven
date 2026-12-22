import { LogicNodeDef, dataIn, execIn, execOut, registerLogicNode, type LogicNodeIO } from '../../../../../extensions/logicBoards/nodes'
import { entityIdOf, strOf } from '../../read'

class RollLootNode extends LogicNodeDef {
  readonly id = 'logic_roll_loot'
  readonly label = 'Roll Loot Table'
  readonly groupId = 'actions'
  readonly subgroupId = 'inventory'
  readonly icon = 'Award'
  readonly tone = 'accent' as const
  readonly description = 'Roll a Loot Table and award results to the wired Target entity.'
  readonly order = 511
  readonly inputs = [
    execIn(),
    dataIn('target', 'Target', 'entity', { wireOnly: true }),
    dataIn('table', 'Loot Table', 'lootTable')
  ]
  readonly outputs = [execOut()]

  execute(io: LogicNodeIO): void {
    const targetId = entityIdOf(io.input('target'))
    if (!targetId) {
      io.issue('Roll Loot requires a wired Target entity')
      io.note('Skipped Roll Loot: Target is unwired', 'fail')
      io.fire('next')
      return
    }
    io.note(io.env.services.rollLoot(targetId, strOf(io.input('table'))), 'pass')
    io.fire('next')
  }
}

registerLogicNode(new RollLootNode(), 'builtin')
