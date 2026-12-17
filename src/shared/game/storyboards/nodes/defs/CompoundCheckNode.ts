import { BUILTIN_BOARD_NODE_OWNER, registerBoardNode } from '../../../../extensions/nodes/registry'
import { ITEM_TEMPLATES } from '../../../templateKinds'
import type { ExportFields } from '../../exports'
import { ConditionNodeDef } from '../kinds/ConditionNodeDef'

export class CompoundCheckNode extends ConditionNodeDef {
  readonly id = 'compound_check'
  readonly label = 'Compound (AND/OR)'
  readonly subgroup = 'Checks & Flags'
  readonly badge = 'LOGIC'
  readonly description = 'Evaluate multiple flag/variable rules combined with AND, OR, or NOT.'
  readonly icon = 'GitFork'
  readonly order = 2501
  readonly defaultData = { logicOp: 'and', rules: [{ flag: '', op: 'is_set', expected: '' }] }
  readonly exports: ExportFields = { itemId: ITEM_TEMPLATES, statKey: 'stat' }
}

registerBoardNode(new CompoundCheckNode(), BUILTIN_BOARD_NODE_OWNER)
