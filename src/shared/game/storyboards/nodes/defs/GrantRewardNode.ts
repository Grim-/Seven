import { BUILTIN_BOARD_NODE_OWNER, registerBoardNode } from '../../../../extensions/nodes/registry'
import { ITEM_TEMPLATES } from '../../../templateKinds'
import type { ExportFields } from '../../exports'
import type { ExposableFieldSpec } from '../../types'
import { StoryNodeDef } from '../StoryNodeDef'

export class GrantRewardNode extends StoryNodeDef {
  readonly id = 'grant_reward'
  readonly label = 'Grant Reward Bundle'
  readonly group = 'Character Actions'
  readonly subgroup = 'Inventory & Growth'
  readonly badge = 'REWARD'
  readonly description = 'Award catalog Items, Gold, and XP together with a celebratory banner.'
  readonly tone = 'ok'
  readonly icon = 'Award'
  readonly order = 5006
  readonly defaultData = { actorRef: '@player', itemId: '', quantity: 1, gold: 0, xp: 0, reason: '' }
  readonly exports: ExportFields = { itemId: ITEM_TEMPLATES }
  readonly exposable: readonly ExposableFieldSpec[] = [
    { key: 'itemId', label: 'Catalog Item', kind: 'item' },
    { key: 'quantity', label: 'Quantity', kind: 'number' },
    { key: 'gold', label: 'Gold', kind: 'number' },
    { key: 'xp', label: 'XP', kind: 'number' },
    { key: 'reason', label: 'Reward Note', kind: 'text' }
  ]
}

registerBoardNode(new GrantRewardNode(), BUILTIN_BOARD_NODE_OWNER)
