import { BUILTIN_BOARD_NODE_OWNER, registerBoardNode } from '../../../../extensions/nodes/registry'
import { ITEM_TEMPLATES } from '../../../templateKinds'
import type { ExportFields } from '../../exports'
import type { ExposableFieldSpec } from '../../types'
import { StoryNodeDef } from '../StoryNodeDef'

export class OpenShopNode extends StoryNodeDef {
  readonly id = 'open_shop'
  readonly label = 'Open Shop'
  readonly group = 'World & Triggers'
  readonly subgroup = 'Encounters & Shops'
  readonly waitsForScreen = true
  readonly badge = 'SHOP'
  readonly description = 'Open a merchant shop stocked from catalog items or a loot table.'
  readonly tone = 'ok'
  readonly icon = 'Store'
  readonly order = 4020
  readonly defaultData = { shopStock: [], shopTableId: '', buyRate: 1, sellRate: 0.5, text: '' }
  readonly exports: ExportFields = { shopTableId: 'loot_table', shopStock: { list: ITEM_TEMPLATES } }
  readonly exposable: readonly ExposableFieldSpec[] = [
    { key: 'shopTableId', label: 'Stock Loot Table', kind: 'loot_table' },
    { key: 'buyRate', label: 'Buy Price Multiplier', kind: 'number' },
    { key: 'sellRate', label: 'Sell Price Multiplier', kind: 'number' },
    { key: 'text', label: 'Shopkeeper Intro', kind: 'textarea' }
  ]
}

registerBoardNode(new OpenShopNode(), BUILTIN_BOARD_NODE_OWNER)
