import { BUILTIN_BOARD_NODE_OWNER, registerBoardNode } from '../../../../extensions/nodes/registry'
import { SHEET_EXPORTS, type ExportFields } from '../../exports'
import { StoryNodeDef } from '../StoryNodeDef'

export class CharMortalityNode extends StoryNodeDef {
  readonly id = 'char_mortality'
  readonly label = 'Kill / Revive Character'
  readonly group = 'Character Actions'
  readonly subgroup = 'Party & Presence'
  readonly badge = 'LIFE'
  readonly description = 'Kill, revive, or toggle fallen state on a character or World NPC.'
  readonly tone = 'alert'
  readonly icon = 'Skull'
  readonly order = 5007
  readonly defaultData = { actorRef: '', mortalityAction: 'revive' }
  readonly exports: ExportFields = { actorRef: SHEET_EXPORTS }
}

registerBoardNode(new CharMortalityNode(), BUILTIN_BOARD_NODE_OWNER)
