import { BUILTIN_BOARD_NODE_OWNER, registerBoardNode } from '../../../../extensions/nodes/registry'
import { SHEET_EXPORTS, type ExportFields } from '../../exports'
import { StoryNodeDef } from '../StoryNodeDef'

export class CharStatNode extends StoryNodeDef {
  readonly id = 'char_stat'
  readonly label = 'Modify Stat / Refill'
  readonly group = 'Character Actions'
  readonly subgroup = 'Stats & Resources'
  readonly badge = 'STAT'
  readonly description = 'Adjust a character stat/resource delta or refill a resource pool (mana, stamina, slots).'
  readonly tone = 'cyan'
  readonly icon = 'Activity'
  readonly order = 5003
  readonly defaultData = { actorRef: '@player', statAction: 'modify', statKey: '', statDelta: '+1' }
  readonly exports: ExportFields = { statKey: 'stat', actorRef: SHEET_EXPORTS }
}

registerBoardNode(new CharStatNode(), BUILTIN_BOARD_NODE_OWNER)
