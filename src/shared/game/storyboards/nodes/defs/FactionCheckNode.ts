import { BUILTIN_BOARD_NODE_OWNER, registerBoardNode } from '../../../../extensions/nodes/registry'
import type { ExportFields } from '../../exports'
import type { ExposableFieldSpec } from '../../types'
import { ConditionNodeDef } from '../kinds/ConditionNodeDef'

export class FactionCheckNode extends ConditionNodeDef {
  readonly id = 'faction_check'
  readonly label = 'Faction Check'
  readonly subgroup = 'World & Actor'
  readonly badge = 'FACTION?'
  readonly description = 'Check a Faction power threshold or diplomatic stance.'
  readonly icon = 'Crown'
  readonly order = 2507
  readonly defaultData = { factionId: '', minPower: 10, stance: '' }
  readonly exports: ExportFields = { factionId: 'faction' }
  readonly exposable: readonly ExposableFieldSpec[] = [
    { key: 'factionId', label: 'Faction', kind: 'faction' },
    { key: 'stance', label: 'Required Stance', kind: 'stance' },
    { key: 'minPower', label: 'Minimum Power', kind: 'number' }
  ]
}

registerBoardNode(new FactionCheckNode(), BUILTIN_BOARD_NODE_OWNER)
