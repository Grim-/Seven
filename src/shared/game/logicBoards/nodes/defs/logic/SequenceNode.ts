import { LogicNodeDef, execIn, execOut, registerLogicNode, type LogicNodeIO } from '../../../../../extensions/logicBoards/nodes'

class SequenceNode extends LogicNodeDef {
  readonly id = 'logic_sequence'
  readonly label = 'Sequence'
  readonly groupId = 'logic'
  readonly subgroupId = 'branching'
  readonly icon = 'ListOrdered'
  readonly tone = 'alert' as const
  readonly description = 'Fires Then 1, Then 2, and Then 3 in order.'
  readonly order = 402
  readonly inputs = [execIn()]
  readonly outputs = [
    execOut('then1', 'Then 1'),
    execOut('then2', 'Then 2'),
    execOut('then3', 'Then 3')
  ]

  execute(io: LogicNodeIO): void {
    io.note('Sequence (1 → 2 → 3)', 'info')
    io.fire('then1')
    io.fire('then2')
    io.fire('then3')
  }
}

registerLogicNode(new SequenceNode(), 'builtin')
