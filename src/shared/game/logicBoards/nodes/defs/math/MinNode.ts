import { registerLogicNode } from '../../../../../extensions/logicBoards/nodes'
import { BinaryMathNodeDef } from '../../kinds/BinaryMathNodeDef'

class MinNode extends BinaryMathNodeDef {
  readonly id = 'logic_min'
  readonly label = 'Min'
  readonly description = 'Smaller of A and B'
  readonly order = 205

  constructor() {
    super(0)
  }

  protected op(a: number, b: number): number {
    return Math.min(a, b)
  }
}

registerLogicNode(new MinNode(), 'builtin')
