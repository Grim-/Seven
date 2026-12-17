import { BUILTIN_BOARD_NODE_OWNER, registerBoardNode } from '../../../../extensions/nodes/registry'
import { SHEET_EXPORTS, type ExportFields } from '../../exports'
import { StoryNodeDef } from '../StoryNodeDef'

export class FactionAuthorityNode extends StoryNodeDef {
  readonly id = 'faction_authority'
  readonly label = 'Faction Authority / Rank'
  readonly group = 'World & Triggers'
  readonly subgroup = 'Factions & World'
  readonly badge = 'RANK'
  readonly description = 'Grant or revoke Faction authority, rank, and command powers.'
  readonly tone = 'accent'
  readonly icon = 'Crown'
  readonly order = 4014
  readonly defaultData = { factionId: '', authorityAction: 'grant', authorityTitle: 'Commander', authorityRank: 'officer', actorRef: '@player' }
  readonly exports: ExportFields = { factionId: 'faction', actorRef: SHEET_EXPORTS }
}

registerBoardNode(new FactionAuthorityNode(), BUILTIN_BOARD_NODE_OWNER)
