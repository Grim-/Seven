import { BUILTIN_BOARD_NODE_OWNER, registerBoardNode } from '../../../../extensions/nodes/registry'
import { SHEET_EXPORTS, type ExportFields } from '../../exports'
import type { ExposableFieldSpec } from '../../types'
import { ConditionNodeDef } from '../kinds/ConditionNodeDef'

export class StatCheckNode extends ConditionNodeDef {
  readonly id = 'stat_check'
  readonly label = 'Stat / Resource Check'
  readonly subgroup = 'World & Actor'
  readonly badge = 'STAT?'
  readonly description = 'Check HP %, Gold, Level, XP, or a resource pool against a threshold.'
  readonly icon = 'Activity'
  readonly order = 2504
  readonly defaultData = { statKey: 'hp_pct', op: 'gte', threshold: 50 }
  readonly exports: ExportFields = { statKey: 'stat', actorRef: SHEET_EXPORTS }
  readonly exposable: readonly ExposableFieldSpec[] = [
    { key: 'statKey', label: 'Stat / Resource', kind: 'stat' },
    { key: 'threshold', label: 'Threshold', kind: 'number' }
  ]
}

registerBoardNode(new StatCheckNode(), BUILTIN_BOARD_NODE_OWNER)
