import { LogicNodeDef, dataIn, dataOut, execIn, execOut, registerLogicNode, runPath, runTurn, type LogicNodeIO, type LogicSteps } from '../../../../../extensions/logicBoards/nodes'
import { numberValue } from '../../../../../graphTypes'
import { boolOf, numOf } from '../../read'

class RepeatWhileNode extends LogicNodeDef {
  readonly id = 'logic_repeat_while'
  readonly label = 'Repeat While'
  readonly groupId = 'logic'
  readonly subgroupId = 'loops'
  readonly icon = 'RefreshCw'
  readonly tone = 'alert' as const
  readonly description = 'Runs Each Step for as long as Condition is true, looking at it again before every step, then runs After All.'
  readonly order = 404.1
  readonly inputs = [
    execIn(),
    dataIn('condition', 'Condition', 'bool', { default: numberValue('bool', [0]), wireOnly: true, hint: 'Wire a check’s Bool' }),
    dataIn('most', 'At Most', 'int', { default: numberValue('int', [100]), span: { min: 1, max: 1000, step: 1 }, hint: 'Stops after this many steps even when Condition is still true' })
  ]
  readonly outputs = [
    execOut('loop', 'Each Step', 'Runs on every repetition'),
    dataOut('index', 'Step Number', 'int', '0 on the first run, 1 on the second, and so on'),
    execOut('done', 'After All', 'Runs once Condition is no longer true')
  ];

  *execute(io: LogicNodeIO): LogicSteps {
    const most = Math.max(1, Math.round(numOf(io.input('most'), 100)))
    let turns = 0
    while (turns < most) {
      io.nextTurn()
      if (!boolOf(io.input('condition'))) break
      const goesOn = yield* runTurn('loop', { index: numberValue('int', [turns]) })
      turns++
      if (!goesOn) break
    }
    io.note(`Repeat While ran ${turns}×${turns >= most ? ' (At Most reached)' : ''}`, 'info')
    yield* runPath('done')
  }
}

registerLogicNode(new RepeatWhileNode(), 'builtin')
