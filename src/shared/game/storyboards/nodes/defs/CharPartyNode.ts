import { BUILTIN_BOARD_NODE_OWNER, registerBoardNode } from '../../../../extensions/nodes/registry'
import { SHEET_EXPORTS, type ExportFields } from '../../exports'
import { StoryNodeDef } from '../StoryNodeDef'

export class CharPartyNode extends StoryNodeDef {
  readonly id = 'char_party'
  readonly label = 'Recruit / Dismiss Party'
  readonly group = 'Character Actions'
  readonly subgroup = 'Party & Presence'
  readonly badge = 'PARTY'
  readonly description = 'Add a Character Sheet to the active Party or dismiss them.'
  readonly tone = 'accent'
  readonly icon = 'Users'
  readonly order = 5008
  readonly defaultData = { actorRef: '', partyAction: 'recruit' }
  readonly exports: ExportFields = { actorRef: SHEET_EXPORTS }
}

registerBoardNode(new CharPartyNode(), BUILTIN_BOARD_NODE_OWNER)
