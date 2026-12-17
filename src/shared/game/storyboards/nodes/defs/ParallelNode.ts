import { BUILTIN_BOARD_NODE_OWNER, registerBoardNode, type BoardPortSpec } from '../../../../extensions/nodes/registry'
import { BranchCountNodeDef } from '../kinds/BranchCountNodeDef'

export class ParallelNode extends BranchCountNodeDef {
  readonly id = 'parallel'
  readonly label = 'Parallel'
  readonly group = 'Flow & Logic'
  readonly subgroup = 'Random & Parallel'
  readonly badge = 'PAR'
  readonly description = 'Fire multiple non-blocking branches simultaneously, then continue.'
  readonly tone = 'cyan'
  readonly icon = 'GitMerge'
  readonly order = 5
  readonly defaultData = { branchCount: 2 }
  readonly prefix = 'branch'
  readonly maxBranches = 8
  readonly addLabel = 'Add side'
  readonly exit: BoardPortSpec = { id: 'next', label: 'Continue', tone: 'ok' }

  branchLabel(n: number): string {
    return `Side ${n}`
  }
}

registerBoardNode(new ParallelNode(), BUILTIN_BOARD_NODE_OWNER)
