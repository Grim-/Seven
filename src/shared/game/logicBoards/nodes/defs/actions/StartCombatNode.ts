import { LogicNodeDef, dataIn, execIn, execOut, registerLogicNode, type LogicNodeIO } from '../../../../../extensions/logicBoards/nodes'
import { entityIdOf, strOf } from '../../read'

class StartCombatNode extends LogicNodeDef {
  readonly id = 'logic_start_combat'
  readonly label = 'Start Combat'
  readonly groupId = 'actions'
  readonly subgroupId = 'encounters'
  readonly icon = 'Swords'
  readonly tone = 'accent' as const
  readonly description = 'Initiate combat involving Target against Creature.'
  readonly order = 521
  readonly inputs = [
    execIn(),
    dataIn('target', 'Target', 'entity', { wireOnly: true }),
    dataIn('creature', 'Creature', 'creature')
  ]
  readonly outputs = [execOut()]

  execute(io: LogicNodeIO): void {
    const targetId = entityIdOf(io.input('target'))
    if (!targetId) {
      io.issue('Start Combat requires a wired Target entity')
      io.note('Skipped Start Combat: Target is unwired', 'fail')
      io.fire('next')
      return
    }
    io.note(io.env.services.startCombat(targetId, strOf(io.input('creature'))), 'pass')
    io.fire('next')
  }
}

registerLogicNode(new StartCombatNode(), 'builtin')
