import { registerLogicNode } from '../../../../../extensions/logicBoards/nodes'
import { BinaryMathNodeDef } from '../../kinds/BinaryMathNodeDef'

class ModuloNode extends BinaryMathNodeDef {
  readonly id = 'logic_mod'
  readonly label = 'Modulo'
  readonly description = 'Remainder of A % B (safe 0 on divide-by-zero)'
  readonly order = 204.5

  constructor() {
    super(5)
  }

  protected op(a: number, b: number): number {
    return b === 0 ? 0 : a % b
  }
}

registerLogicNode(new ModuloNode(), 'builtin')
