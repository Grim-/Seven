import { LogicNodeDef, dataIn, execIn, execOut, registerLogicNode, type LogicNodeIO } from '../../../../../extensions/logicBoards/nodes'
import { runPieces, targetOf } from '../../parts'
import { strOf } from '../../read'

class StartCombatNode extends LogicNodeDef {
  readonly id = 'logic_start_combat'
  readonly label = 'Start Combat'
  readonly groupId = 'actions'
  readonly subgroupId = 'encounters'
  readonly icon = 'Swords'
  readonly tone = 'accent' as const
  readonly description = 'Puts Creature beside Target and starts a turn-based fight between them.'
  readonly order = 521
  readonly pieces = ['world.startCombat']
  readonly inputs = [
    execIn(),
    dataIn('target', 'Target', 'entity', { wireOnly: true, hint: 'Who fights: a character standing on a map' }),
    dataIn('creature', 'Creature', 'creature')
  ]
  readonly outputs = [execOut()]

  execute(io: LogicNodeIO): void {
    const target = targetOf(io, this.label)
    const creature = strOf(io.input('creature'))
    if (target && !creature) io.issue(`${this.label} has no Creature picked`)
    else if (target) runPieces(io, { target, defs: [{ type: 'world.startCombat', creature }] })
    io.fire('next')
  }
}

registerLogicNode(new StartCombatNode(), 'builtin')
