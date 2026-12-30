import { LogicNodeDef, dataIn, dataOut, execIn, execOut, registerLogicNode, runPath, runTurn, type LogicNodeIO, type LogicSteps } from '../../../../../extensions/logicBoards/nodes'
import { numberValue } from '../../../../../graphTypes'
import { numOf } from '../../read'

class RepeatNode extends LogicNodeDef {
  readonly id = 'logic_repeat'
  readonly label = 'Repeat'
  readonly groupId = 'logic'
  readonly subgroupId = 'loops'
  readonly icon = 'Repeat'
  readonly tone = 'alert' as const
  readonly description = 'Runs Each Step a set number of times (up to 64), then fires After All.'
  readonly order = 404
  readonly inputs = [
    execIn(),
    dataIn('count', 'Times', 'int', { default: numberValue('int', [3]), span: { min: 0, max: 64, step: 1 }, hint: 'How many times to repeat' })
  ]
  readonly outputs = [
    execOut('loop', 'Each Step', 'Runs on every repetition'),
    dataOut('index', 'Step Number', 'int', '0 on the first run, 1 on the second, and so on'),
    execOut('done', 'After All', 'Runs after all repetitions complete')
  ];

  *execute(io: LogicNodeIO): LogicSteps {
    const count = Math.max(0, Math.min(64, Math.round(numOf(io.input('count'), 0))))
    io.note(`Repeat ${count}×`, 'info')
    for (let i = 0; i < count; i++) {
      if (!(yield* runTurn('loop', { index: numberValue('int', [i]) }))) break
    }
    yield* runPath('done')
  }
}

registerLogicNode(new RepeatNode(), 'builtin')
