import { LogicNodeDef, execIn, execOut, registerLogicNode, type LogicNodeIO } from '../../../../../extensions/logicBoards/nodes'

class SequenceNode extends LogicNodeDef {
  readonly id = 'logic_sequence'
  readonly label = 'Sequence'
  readonly groupId = 'logic'
  readonly subgroupId = 'branching'
  readonly icon = 'ListOrdered'
  readonly tone = 'alert' as const
  readonly description = 'Runs every step connected to Then in order from top to bottom. Drag steps in the list or on the canvas to reorder.'
  readonly order = 402
  readonly inputs = [execIn()]
  readonly outputs = [
    execOut('then', 'Then', 'Connect as many steps as you want; drag steps up or down to change run order', {
      ordered: true,
      addStepLabel: 'Add step'
    })
  ]

  execute(io: LogicNodeIO): void {
    io.note('Sequence (run steps in order)', 'info')
    io.fire('then')
  }
}

registerLogicNode(new SequenceNode(), 'builtin')
