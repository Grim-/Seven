import { registerLogicNode } from '../../../../../extensions/logicBoards/nodes'
import { BoolLogicNodeDef } from '../../kinds/BoolLogicNodeDef'

class NotNode extends BoolLogicNodeDef {
  readonly id = 'logic_not'
  readonly label = 'Not'
  readonly description = 'Inverts a Bool.'
  readonly order = 243

  constructor() {
    super(true)
  }

  protected fn(a: boolean): boolean {
    return !a
  }
}

registerLogicNode(new NotNode(), 'builtin')
