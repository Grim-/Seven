import { BUILTIN_BOARD_NODE_OWNER, registerBoardNode, type BoardPortSpec } from '../../../../extensions/nodes/registry'
import { BranchCountNodeDef } from '../kinds/BranchCountNodeDef'

export class SequenceNode extends BranchCountNodeDef {
  readonly id = 'sequence'
  readonly label = 'Sequence'
  readonly group = 'Flow & Logic'
  readonly subgroup = 'Branching & Routing'
  readonly badge = 'SEQ'
  readonly description = 'Run child branches in order (Step 1 → Step 2 → …); stops on failure.'
  readonly tone = 'cyan'
  readonly icon = 'ListOrdered'
  readonly order = 0
  readonly defaultData = { branchCount: 3 }
  readonly prefix = 'step'
  readonly maxBranches = 12
  readonly addLabel = 'Add step'
  readonly exit: BoardPortSpec = { id: 'done', label: 'After All', tone: 'ok' }

  branchLabel(n: number): string {
    return `Step ${n}`
  }
}

registerBoardNode(new SequenceNode(), BUILTIN_BOARD_NODE_OWNER)
