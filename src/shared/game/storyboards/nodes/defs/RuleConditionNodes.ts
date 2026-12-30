import { BUILTIN_BOARD_NODE_OWNER, registerBoardNode } from '../../../../extensions/nodes/registry'
import type { ConditionKindMeta } from '../../../rules/conditionKinds'
import { conditionLeafMetas, defaultCondition } from '../../../rules/conditions'
import { CONDITION_EXPORTS, type ExportFields } from '../../exports'
import { ConditionNodeDef } from '../kinds/ConditionNodeDef'

/** One `cond_<kind>` node per rule condition kind (`conditionLeafMetas()`), checking that condition. */
export class RuleConditionNode extends ConditionNodeDef {
  readonly id: string
  readonly label: string
  readonly subgroup = 'Character Rules'
  readonly badge: string
  readonly description: string
  readonly icon: string
  readonly order: number
  readonly defaultData: Record<string, unknown>
  readonly exports: ExportFields = { condition: CONDITION_EXPORTS }

  constructor(meta: ConditionKindMeta, index: number) {
    super()
    this.id = `cond_${meta.kind}`
    this.label = meta.label
    this.badge = meta.kind.replace(/[^a-zA-Z]/g, '').slice(0, 4).toUpperCase()
    this.description = meta.description
    this.icon = meta.icon ?? 'Shield'
    this.order = 2000 + index
    this.defaultData = { condition: defaultCondition(meta.kind) }
  }
}

conditionLeafMetas().forEach((meta, i) => registerBoardNode(new RuleConditionNode(meta, i), BUILTIN_BOARD_NODE_OWNER))
