import { registerLogicNode } from '../../../../../extensions/logicBoards/nodes'
import { BoolLogicNodeDef } from '../../kinds/BoolLogicNodeDef'

class OrNode extends BoolLogicNodeDef {
  readonly id = 'logic_or'
  readonly label = 'Or'
  readonly description = 'True when either A or B is true.'
  readonly order = 242

  protected fn(a: boolean, b: boolean): boolean {
    return a || b
  }
}

registerLogicNode(new OrNode(), 'builtin')
