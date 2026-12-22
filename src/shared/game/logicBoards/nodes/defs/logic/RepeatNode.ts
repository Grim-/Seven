import { LogicNodeDef, dataIn, dataOut, execIn, execOut, registerLogicNode, type LogicNodeIO } from '../../../../../extensions/logicBoards/nodes'
import { numberValue } from '../../../../../graphTypes'
import { numOf } from '../../read'

class RepeatNode extends LogicNodeDef {
  readonly id = 'logic_repeat'
  readonly label = 'Repeat'
  readonly groupId = 'logic'
  readonly subgroupId = 'loops'
  readonly icon = 'Repeat'
  readonly tone = 'alert' as const
  readonly description = 'Runs Loop Body Count times (capped at 64), outputting Index each iteration, then fires Done.'
  readonly order = 404
  readonly inputs = [
    execIn(),
    dataIn('count', 'Count', 'int', { default: numberValue('int', [3]), span: { min: 0, max: 64, step: 1 } })
  ]
  readonly outputs = [
    execOut('loop', 'Loop Body'),
    dataOut('index', 'Index', 'int'),
    execOut('done', 'Done')
  ]

  execute(io: LogicNodeIO): void {
    const count = Math.max(0, Math.min(64, Math.round(numOf(io.input('count'), 0))))
    io.note(`Repeat ${count}×`, 'info')
    for (let i = 0; i < count; i++) {
      io.fire('loop', { index: numberValue('int', [i]) })
    }
    io.fire('done')
  }
}

registerLogicNode(new RepeatNode(), 'builtin')
