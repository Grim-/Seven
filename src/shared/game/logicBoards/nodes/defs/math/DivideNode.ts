import { registerLogicNode } from '../../../../../extensions/logicBoards/nodes'
import { BinaryMathNodeDef } from '../../kinds/BinaryMathNodeDef'

class DivideNode extends BinaryMathNodeDef {
  readonly id = 'logic_div'
  readonly label = 'Divide'
  readonly description = 'A / B (safe 0 on divide-by-zero)'
  readonly order = 204

  constructor() {
    super(2)
  }

  protected op(a: number, b: number): number {
    return b === 0 ? 0 : a / b
  }
}

registerLogicNode(new DivideNode(), 'builtin')
