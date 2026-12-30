import { LogicNodeDef, dataIn, dataOut, execIn, execOut, registerLogicNode, type LogicNodeIO } from '../../../../../extensions/logicBoards/nodes'
import { numberValue } from '../../../../../graphTypes'
import { countedFlag, flagKeyIn } from '../../parts'
import { numOf } from '../../read'

class AddToFlagNode extends LogicNodeDef {
  readonly id = 'logic_add_to_flag'
  readonly label = 'Add to Flag'
  readonly groupId = 'actions'
  readonly subgroupId = 'world'
  readonly icon = 'Flag'
  readonly tone = 'ok' as const
  readonly description = 'Counts on a flag kept on the World Save: adds Amount to it, or takes away with a minus. A flag never saved starts at 0.'
  readonly order = 620.1
  readonly inputs = [
    execIn(),
    flagKeyIn('wolves_slain'),
    dataIn('amount', 'Amount', 'float', { default: numberValue('float', [1]), span: { min: -100, max: 100, step: 1 } })
  ]
  readonly outputs = [execOut(), dataOut('value', 'New Value', 'float')]

  execute(io: LogicNodeIO): void {
    const flag = countedFlag(io, this.label)
    if (!flag) {
      io.fire('next')
      return
    }
    const value = flag.count + numOf(io.input('amount'), 1)
    io.env.services.setFlag(flag.key, value)
    io.note(`"${flag.key}" is now ${value}`, 'pass')
    io.fire('next', { value: numberValue('float', [value]) })
  }
}

registerLogicNode(new AddToFlagNode(), 'builtin')
