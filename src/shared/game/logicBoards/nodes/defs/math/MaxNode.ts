import { registerLogicNode } from '../../../../../extensions/logicBoards/nodes'
import { BinaryMathNodeDef } from '../../kinds/BinaryMathNodeDef'

class MaxNode extends BinaryMathNodeDef {
  readonly id = 'logic_max'
  readonly label = 'Max'
  readonly description = 'Larger of A and B'
  readonly order = 206

  constructor() {
    super(0)
  }

  protected op(a: number, b: number): number {
    return Math.max(a, b)
  }
}

registerLogicNode(new MaxNode(), 'builtin')
