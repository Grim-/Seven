import { LogicNodeDef, dataIn, execIn, execOut, registerLogicNode, type LogicNodeIO } from '../../../../../extensions/logicBoards/nodes'
import { numberValue } from '../../../../../graphTypes'
import { entityIdOf, numOf, strOf } from '../../read'

class MoveCharacterNode extends LogicNodeDef {
  readonly id = 'logic_move_entity'
  readonly label = 'Move Character'
  readonly groupId = 'actions'
  readonly subgroupId = 'characters'
  readonly icon = 'Navigation'
  readonly tone = 'accent' as const
  readonly description = 'Move or teleport the wired Target entity to a Map and Vector2 position.'
  readonly order = 520
  readonly inputs = [
    execIn(),
    dataIn('target', 'Target', 'entity', { wireOnly: true }),
    dataIn('map', 'Target Map', 'mapRef', { optional: true }),
    dataIn('position', 'Position', 'vec2', { default: numberValue('vec2', [0, 0]) })
  ]
  readonly outputs = [execOut()]

  execute(io: LogicNodeIO): void {
    const targetId = entityIdOf(io.input('target'))
    if (!targetId) {
      io.issue('Move Entity requires a wired Target entity')
      io.note('Skipped Move Entity: Target is unwired', 'fail')
      io.fire('next')
      return
    }
    const mapRef = strOf(io.input('map'), io.env.activeMapRef)
    const pos = io.input('position')
    const pt: [number, number] = [numOf(pos, 0, 0), numOf(pos, 0, 1)]
    io.note(io.env.services.moveEntity(targetId, mapRef, pt), 'pass')
    io.fire('next')
  }
}

registerLogicNode(new MoveCharacterNode(), 'builtin')
