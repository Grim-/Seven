import { LogicNodeDef, dataIn, execIn, execOut, registerLogicNode, type LogicNodeIO } from '../../../../../extensions/logicBoards/nodes'
import { ROLLS_IN, runPiecesOn, targetsIn, targetsOf } from '../../parts'
import { strOf } from '../../read'

class RollLootNode extends LogicNodeDef {
  readonly id = 'logic_roll_loot'
  readonly label = 'Roll Loot Table'
  readonly groupId = 'actions'
  readonly subgroupId = 'inventory'
  readonly icon = 'Award'
  readonly tone = 'accent' as const
  readonly description = 'Rolls a Loot Table and gives Target what comes up. The members of a Group each get a roll of their own, or all find the same.'
  readonly order = 511
  readonly pieces = ['world.rollLoot']
  readonly inputs = [
    execIn(),
    targetsIn('One character or object, or a Group: then each of them gets loot'),
    dataIn('table', 'Loot Table', 'lootTable'),
    ROLLS_IN
  ]
  readonly outputs = [execOut()]

  execute(io: LogicNodeIO): void {
    runPiecesOn(io, targetsOf(io, this.label), () => {
      const table = strOf(io.input('table'))
      if (table) return { defs: [{ type: 'world.rollLoot', table }] }
      io.issue(`${this.label} has no Loot Table picked`)
      return null
    })
    io.fire('next')
  }
}

registerLogicNode(new RollLootNode(), 'builtin')
