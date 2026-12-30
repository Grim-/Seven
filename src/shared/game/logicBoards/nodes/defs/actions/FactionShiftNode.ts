import { LogicNodeDef, dataIn, execIn, execOut, registerLogicNode, type LogicNodeIO } from '../../../../../extensions/logicBoards/nodes'
import { numberValue } from '../../../../../graphTypes'
import { tell } from '../../parts'
import { numOf, strOf } from '../../read'

class FactionShiftNode extends LogicNodeDef {
  readonly id = 'logic_faction_shift'
  readonly label = 'Faction Shift'
  readonly groupId = 'actions'
  readonly subgroupId = 'factions'
  readonly icon = 'Crown'
  readonly tone = 'ok' as const
  readonly description = 'Changes a Faction’s power and how it feels about everyone it has no other feelings for, and can post a notice on the World Board.'
  readonly order = 621
  readonly pieces = ['world.updateFaction']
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
    const faction = strOf(io.input('faction'))
    if (!faction) io.issue(`${this.label} has no Faction picked`)
    else tell(io, io.env.services.factionShift(faction, numOf(io.input('powerDelta'), 0), strOf(io.input('stance')), strOf(io.input('notice')).trim()))
    io.fire('next')
  }
}

registerLogicNode(new FactionShiftNode(), 'builtin')
