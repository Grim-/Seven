import { registerLogicNode } from '../../../../../extensions/logicBoards/nodes'
import { BinaryMathNodeDef } from '../../kinds/BinaryMathNodeDef'

class SubtractNode extends BinaryMathNodeDef {
  readonly id = 'logic_sub'
  readonly label = 'Subtract'
  readonly description = 'A - B'
  readonly order = 202

  constructor() {
    super(1)
  }

  protected op(a: number, b: number): number {
    return a - b
  }
}

registerLogicNode(new SubtractNode(), 'builtin')
