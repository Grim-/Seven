import { BUILTIN_BOARD_NODE_OWNER, registerBoardNode } from '../../../../extensions/nodes/registry'
import type { ExposableFieldSpec } from '../../types'
import { ConditionNodeDef } from '../kinds/ConditionNodeDef'

export class BranchNode extends ConditionNodeDef {
  readonly id = 'branch'
  readonly label = 'Flag / Var Check'
  readonly subgroup = 'Checks & Flags'
  readonly badge = 'IF'
  readonly description = 'Compare any flag or variable (=, !=, >, >=, <, <=, contains) → True / False.'
  readonly icon = 'GitBranch'
  readonly order = 2500
  readonly defaultData = { flag: '', op: 'is_set', expected: '' }
  readonly exposable: readonly ExposableFieldSpec[] = [
    { key: 'flag', label: 'Flag / Variable', kind: 'flag' },
    { key: 'expected', label: 'Expected Value', kind: 'text' }
  ]
}

registerBoardNode(new BranchNode(), BUILTIN_BOARD_NODE_OWNER)
