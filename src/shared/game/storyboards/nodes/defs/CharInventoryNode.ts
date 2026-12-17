import { BUILTIN_BOARD_NODE_OWNER, registerBoardNode } from '../../../../extensions/nodes/registry'
import { ITEM_TEMPLATES } from '../../../templateKinds'
import { SHEET_EXPORTS, type ExportFields } from '../../exports'
import { StoryNodeDef } from '../StoryNodeDef'

export class CharInventoryNode extends StoryNodeDef {
  readonly id = 'char_inventory'
  readonly label = 'Give / Take Item & Gold'
  readonly group = 'Character Actions'
  readonly subgroup = 'Inventory & Growth'
  readonly badge = 'ITEM'
  readonly description = 'Give or remove catalog items and gold on any character or party.'
  readonly tone = 'ok'
  readonly icon = 'Package'
  readonly order = 5004
  readonly defaultData = { actorRef: '@player', inventoryAction: 'give', itemId: '', quantity: 1, gold: 0, reason: '' }
  readonly exports: ExportFields = { itemId: ITEM_TEMPLATES, actorRef: SHEET_EXPORTS }
}

registerBoardNode(new CharInventoryNode(), BUILTIN_BOARD_NODE_OWNER)
