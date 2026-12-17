import { BUILTIN_BOARD_NODE_OWNER, registerBoardNode } from '../../../../extensions/nodes/registry'
import { SHEET_EXPORTS, type ExportFields } from '../../exports'
import type { ExposableFieldSpec } from '../../types'
import { StoryNodeDef } from '../StoryNodeDef'

export class TriggerDamageNode extends StoryNodeDef {
  readonly id = 'trigger_damage'
  readonly label = 'Deal Damage'
  readonly group = 'Character Actions'
  readonly subgroup = 'Health & Status'
  readonly badge = 'DMG'
  readonly description = 'Deal damage (flat number or dice formula like 2d6) to any character, party, or {{var}}.'
  readonly tone = 'alert'
  readonly icon = 'Swords'
  readonly order = 5000
  readonly defaultData = { actorRef: '@player', damageAmount: '10', damageType: 'piercing' }
  readonly exports: ExportFields = { damageType: 'damage_type', actorRef: SHEET_EXPORTS }
  readonly exposable: readonly ExposableFieldSpec[] = [
    { key: 'damageAmount', label: 'Damage / Dice', kind: 'text' },
    { key: 'damageType', label: 'Damage Type', kind: 'damage_type' },
    { key: 'actorRef', label: 'Target', kind: 'actor_multi' }
  ]
}

registerBoardNode(new TriggerDamageNode(), BUILTIN_BOARD_NODE_OWNER)
