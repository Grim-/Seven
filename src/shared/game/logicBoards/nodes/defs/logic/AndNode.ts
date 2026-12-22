import { registerLogicNode } from '../../../../../extensions/logicBoards/nodes'
import { BoolLogicNodeDef } from '../../kinds/BoolLogicNodeDef'

class AndNode extends BoolLogicNodeDef {
  readonly id = 'logic_and'
  readonly label = 'And'
  readonly description = 'True when both A and B are true.'
  readonly order = 241

  protected fn(a: boolean, b: boolean): boolean {
    return a && b
  }
}

registerLogicNode(new AndNode(), 'builtin')
