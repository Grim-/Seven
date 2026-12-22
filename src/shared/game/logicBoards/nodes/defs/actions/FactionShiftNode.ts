import { LogicNodeDef, dataIn, execIn, execOut, registerLogicNode, type LogicNodeIO } from '../../../../../extensions/logicBoards/nodes'
import { numberValue } from '../../../../../graphTypes'
import { numOf, strOf } from '../../read'

class FactionShiftNode extends LogicNodeDef {
  readonly id = 'logic_faction_shift'
  readonly label = 'Faction Shift'
  readonly groupId = 'actions'
  readonly subgroupId = 'factions'
  readonly icon = 'Crown'
  readonly tone = 'ok' as const
  readonly description = 'Adjust Faction power, diplomatic stance, or post a notice to the World Board.'
  readonly order = 621
  readonly inputs = [
    execIn(),
    dataIn('faction', 'Faction', 'faction'),
    dataIn('powerDelta', 'Power Delta', 'float', { default: numberValue('float', [5]), span: { min: -100, max: 100, step: 1 } }),
    dataIn('stance', 'Stance', 'stance', {
      optional: true,
      default: { kind: 'ref', refType: 'stance', id: '' },
      hint: 'Keep Current'
    }),
    dataIn('notice', 'Board Notice', 'string', { optional: true, default: { kind: 'string', value: '' } })
  ]
  readonly outputs = [execOut()]

  execute(io: LogicNodeIO): void {
    io.note(
      io.env.services.factionShift(
        strOf(io.input('faction')),
        numOf(io.input('powerDelta'), 0),
        strOf(io.input('stance')),
        strOf(io.input('notice'))
      ),
      'pass'
    )
    io.fire('next')
  }
}

registerLogicNode(new FactionShiftNode(), 'builtin')
