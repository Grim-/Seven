import { BUILTIN_BOARD_NODE_OWNER, registerBoardNode } from '../../../../extensions/nodes/registry'
import { CREATURE_TEMPLATES } from '../../../templateKinds'
import type { ExportFields } from '../../exports'
import type { ExposableFieldSpec } from '../../types'
import { StoryNodeDef } from '../StoryNodeDef'

export class TriggerCombatNode extends StoryNodeDef {
  readonly id = 'trigger_combat'
  readonly label = 'Start Combat'
  readonly group = 'World & Triggers'
  readonly subgroup = 'Encounters & Shops'
  readonly badge = 'FIGHT'
  readonly description = 'Initiate turn-based combat against a creature or blueprint.'
  readonly tone = 'alert'
  readonly icon = 'Swords'
  readonly order = 5012
  readonly defaultData = { monsterId: '' }
  readonly exports: ExportFields = { monsterId: CREATURE_TEMPLATES }
  readonly exposable: readonly ExposableFieldSpec[] = [{ key: 'monsterId', label: 'Enemy / Creature', kind: 'monster' }]
}

registerBoardNode(new TriggerCombatNode(), BUILTIN_BOARD_NODE_OWNER)
