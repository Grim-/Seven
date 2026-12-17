import { BUILTIN_BOARD_NODE_OWNER, registerBoardNode } from '../../../../extensions/nodes/registry'
import { SHEET_EXPORTS, type ExportFields } from '../../exports'
import type { ExposableFieldSpec } from '../../types'
import { StoryNodeDef } from '../StoryNodeDef'

export class TriggerHealNode extends StoryNodeDef {
  readonly id = 'trigger_heal'
  readonly label = 'Heal Character'
  readonly group = 'Character Actions'
  readonly subgroup = 'Health & Status'
  readonly badge = 'HEAL'
  readonly description = 'Restore health (flat number or dice formula) to any character, party, or {{var}}.'
  readonly tone = 'ok'
  readonly icon = 'HeartPulse'
  readonly order = 5001
  readonly defaultData = { actorRef: '@player', healAmount: '25' }
  readonly exports: ExportFields = { actorRef: SHEET_EXPORTS }
  readonly exposable: readonly ExposableFieldSpec[] = [
    { key: 'healAmount', label: 'Heal Amount / Dice', kind: 'text' },
    { key: 'actorRef', label: 'Target', kind: 'actor_multi' }
  ]
}

registerBoardNode(new TriggerHealNode(), BUILTIN_BOARD_NODE_OWNER)
