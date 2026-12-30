import { LogicNodeDef, dataIn, dataOut, execIn, execOut, registerLogicNode, type LogicNodeIO } from '../../../../../extensions/logicBoards/nodes'
import { numberValue } from '../../../../../graphTypes'
import { countedFlag, flagKeyIn, tell } from '../../parts'
import { numOf } from '../../read'

class CountToNode extends LogicNodeDef {
  readonly id = 'logic_count_to'
  readonly label = 'Count To'
  readonly groupId = 'logic'
  readonly subgroupId = 'guards'
  readonly icon = 'ListOrdered'
  readonly tone = 'alert' as const
  readonly description =
    'Counts up on a flag kept on the World Save, and runs Reached the one time it gets to Goal: Counting before that, Already There after. Clear Flag starts it over.'
  readonly order = 405.1
  readonly inputs = [
    execIn(),
    flagKeyIn('wolves_slain'),
    dataIn('goal', 'Goal', 'float', { default: numberValue('float', [5]), span: { min: 1, max: 100, step: 1 } }),
    dataIn('amount', 'Counts As', 'float', { default: numberValue('float', [1]), span: { min: 1, max: 100, step: 1 }, hint: 'Added each time' })
  ]
  readonly outputs = [
    execOut('counting', 'Counting', 'Counted, and not there yet'),
    execOut('reached', 'Reached', 'Once, as it gets to Goal'),
    execOut('already', 'Already There', 'Nothing more is counted'),
    dataOut('count', 'Count', 'float')
  ]

  execute(io: LogicNodeIO): void {
    const flag = countedFlag(io, this.label)
    if (!flag) return
    const goal = numOf(io.input('goal'), 5)
    const already = flag.count >= goal
    const count = already ? flag.count : flag.count + numOf(io.input('amount'), 1)
    if (!already) tell(io, io.env.services.setFlag(flag.key, count))
    io.note(`${this.label}: ${count} of ${goal}`, count >= goal ? 'pass' : 'info')
    io.fire(already ? 'already' : count >= goal ? 'reached' : 'counting', { count: numberValue('float', [count]) })
  }
}

registerLogicNode(new CountToNode(), 'builtin')
