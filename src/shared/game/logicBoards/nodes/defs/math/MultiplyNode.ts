import { registerLogicNode } from '../../../../../extensions/logicBoards/nodes'
import { BinaryMathNodeDef } from '../../kinds/BinaryMathNodeDef'

class MultiplyNode extends BinaryMathNodeDef {
  readonly id = 'logic_mul'
  readonly label = 'Multiply'
  readonly description = 'A * B'
  readonly order = 203

  constructor() {
    super(2)
  }

  protected op(a: number, b: number): number {
    return a * b
  }
}

registerLogicNode(new MultiplyNode(), 'builtin')
