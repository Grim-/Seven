import { BUILTIN_BOARD_NODE_OWNER, registerBoardNode } from '../../../../extensions/nodes/registry'
import type { ExportFields } from '../../exports'
import type { ExposableFieldSpec } from '../../types'
import { StoryNodeDef } from '../StoryNodeDef'

export class TriggerLootNode extends StoryNodeDef {
  readonly id = 'trigger_loot'
  readonly label = 'Roll Loot Table'
  readonly group = 'World & Triggers'
  readonly subgroup = 'Encounters & Shops'
  readonly badge = 'LOOT'
  readonly description = 'Roll a stored Loot Table and award its items/gold to the target actor.'
  readonly tone = 'ok'
  readonly icon = 'Award'
  readonly order = 5011
  readonly defaultData = { lootTableId: '', actorRef: '@player' }
  readonly exports: ExportFields = { lootTableId: 'loot_table' }
  readonly exposable: readonly ExposableFieldSpec[] = [{ key: 'lootTableId', label: 'Loot Table', kind: 'loot_table' }]
}

registerBoardNode(new TriggerLootNode(), BUILTIN_BOARD_NODE_OWNER)
