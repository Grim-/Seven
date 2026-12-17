import { BUILTIN_BOARD_NODE_OWNER, registerBoardNode } from '../../../../extensions/nodes/registry'
import type { ExportFields } from '../../exports'
import type { ExposableFieldSpec } from '../../types'
import { StoryNodeDef } from '../StoryNodeDef'

export class FactionShiftNode extends StoryNodeDef {
  readonly id = 'faction_shift'
  readonly label = 'Faction / Rumor Shift'
  readonly group = 'World & Triggers'
  readonly subgroup = 'Factions & World'
  readonly badge = 'FACTION'
  readonly description = 'Shift Faction power, diplomatic stance, or post a decree to the World Board.'
  readonly tone = 'ok'
  readonly icon = 'Crown'
  readonly order = 4013
  readonly defaultData = { factionId: '', powerDelta: 5, boardMessage: '' }
  readonly exports: ExportFields = { factionId: 'faction' }
  readonly exposable: readonly ExposableFieldSpec[] = [
    { key: 'factionId', label: 'Faction', kind: 'faction' },
    { key: 'stance', label: 'Set Stance', kind: 'stance' },
    { key: 'powerDelta', label: 'Power Change', kind: 'number' },
    { key: 'boardMessage', label: 'Board Notice', kind: 'text' }
  ]
}

registerBoardNode(new FactionShiftNode(), BUILTIN_BOARD_NODE_OWNER)
