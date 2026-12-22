import { registerLogicNode } from '../../../../../extensions/logicBoards/nodes'
import { BinaryMathNodeDef } from '../../kinds/BinaryMathNodeDef'

class AddNode extends BinaryMathNodeDef {
  readonly id = 'logic_add'
  readonly label = 'Add'
  readonly description = 'A + B'
  readonly order = 201

  constructor() {
    super(1)
  }

  protected op(a: number, b: number): number {
    return a + b
  }
}

registerLogicNode(new AddNode(), 'builtin')
