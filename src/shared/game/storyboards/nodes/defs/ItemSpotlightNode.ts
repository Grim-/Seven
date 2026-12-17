import { BUILTIN_BOARD_NODE_OWNER, registerBoardNode } from '../../../../extensions/nodes/registry'
import { ITEM_TEMPLATES } from '../../../templateKinds'
import { STAGE_EXPORTS, type ExportFields } from '../../exports'
import type { ExposableFieldSpec } from '../../types'
import { StoryNodeDef } from '../StoryNodeDef'

export class ItemSpotlightNode extends StoryNodeDef {
  readonly id = 'item_spotlight'
  readonly label = 'Item / Relic Reveal'
  readonly group = 'Story & Stage'
  readonly subgroup = 'Comic & Visuals'
  readonly stage = true
  readonly badge = 'RELIC'
  readonly description = 'Illustrated Zelda / BG3-style artifact discovery showcase pulled live from a Catalog Item (with optional grant).'
  readonly tone = 'accent'
  readonly icon = 'Gem'
  readonly order = 3007
  readonly defaultData = { subtitle: 'Relic Acquired', caption: '', grantItemOnView: false }
  readonly exports: ExportFields = { ...STAGE_EXPORTS, itemId: ITEM_TEMPLATES }
  readonly exposable: readonly ExposableFieldSpec[] = [
    { key: 'itemId', label: 'Catalog Item', kind: 'item' },
    { key: 'subtitle', label: 'Eyebrow / Rarity', kind: 'text' },
    { key: 'caption', label: 'Flavor / Lore Note', kind: 'textarea' },
    { key: 'image', label: 'Custom Relic Art', kind: 'art' }
  ]
}

registerBoardNode(new ItemSpotlightNode(), BUILTIN_BOARD_NODE_OWNER)
