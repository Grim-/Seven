import { BUILTIN_BOARD_NODE_OWNER, registerBoardNode, type BoardPortSpec } from '../../../../extensions/nodes/registry'
import { BranchCountNodeDef } from '../kinds/BranchCountNodeDef'

export class SelectorNode extends BranchCountNodeDef {
  readonly id = 'selector'
  readonly label = 'Selector (Fallback)'
  readonly group = 'Flow & Logic'
  readonly subgroup = 'Branching & Routing'
  readonly badge = 'SEL'
  readonly description = 'Try child branches in priority order until the first succeeds.'
  readonly tone = 'cyan'
  readonly icon = 'GitFork'
  readonly order = 1
  readonly defaultData = { branchCount: 3 }
  readonly prefix = 'try'
  readonly maxBranches = 12
  readonly addLabel = 'Add fallback'
  readonly exit: BoardPortSpec = { id: 'fallback', label: 'Fallback', tone: 'alert' }

  branchLabel(n: number): string {
    return `Try ${n}`
  }
}

registerBoardNode(new SelectorNode(), BUILTIN_BOARD_NODE_OWNER)
