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
  readonly description = 'Send the wired Target entity to a Destination, or to a tile of one map layer of a Map.'
  readonly order = 520
  readonly inputs = [
    execIn(),
    dataIn('target', 'Target', 'entity', { wireOnly: true }),
    dataIn('destination', 'Destination', 'destination', { optional: true, common: true, section: 'Common', hint: 'A door, place, map, vessel or the way back' }),
    dataIn('map', 'Target Map', 'mapRef', { optional: true, section: 'Coordinates' }),
    dataIn('position', 'Position', 'vec2', { section: 'Coordinates', default: numberValue('vec2', [0, 0]) }),
    dataIn('layer', 'Map Layer', 'string', { optional: true, section: 'Coordinates', hint: 'Map layer id; left out, uses the map’s main layer' })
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
    const destination = io.input('destination')
    const pos = io.input('position')
    const went =
      destination?.kind === 'destination'
        ? io.env.services.sendTo(targetId, destination.to)
        : io.env.services.moveEntity(targetId, strOf(io.input('map'), io.env.activeMapRef), strOf(io.input('layer')), [numOf(pos, 0, 0), numOf(pos, 0, 1)])
    io.note(went.summary, went.ok ? 'pass' : 'fail')
    io.fire('next')
  }
}

registerLogicNode(new MoveCharacterNode(), 'builtin')
