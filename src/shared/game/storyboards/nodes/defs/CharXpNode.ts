import { BUILTIN_BOARD_NODE_OWNER, registerBoardNode } from '../../../../extensions/nodes/registry'
import { SHEET_EXPORTS, type ExportFields } from '../../exports'
import { StoryNodeDef } from '../StoryNodeDef'

export class CharXpNode extends StoryNodeDef {
  readonly id = 'char_xp'
  readonly label = 'Award XP'
  readonly group = 'Character Actions'
  readonly subgroup = 'Inventory & Growth'
  readonly badge = 'XP'
  readonly description = 'Award experience points to a character or the entire party.'
  readonly tone = 'ok'
  readonly icon = 'Award'
  readonly order = 5005
  readonly defaultData = { actorRef: '@party:all', xp: 100, reason: '' }
  readonly exports: ExportFields = { actorRef: SHEET_EXPORTS }
}

registerBoardNode(new CharXpNode(), BUILTIN_BOARD_NODE_OWNER)
