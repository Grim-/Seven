import { LogicNodeDef, dataIn, execIn, execOut, registerLogicNode, runPath, waitFor, type LogicNodeIO, type LogicSteps } from '../../../../../extensions/logicBoards/nodes'
import { tell } from '../../parts'
import { strOf } from '../../read'

class EmitSignalNode extends LogicNodeDef {
  readonly id = 'logic_emit_signal'
  readonly label = 'Emit Signal'
  readonly groupId = 'boards'
  readonly subgroupId = 'signals'
  readonly icon = 'Radio'
  readonly tone = 'alert' as const
  readonly description = 'Runs every Logic Board and Storyboard of this World that listens for Signal, then goes on.'
  readonly order = 420
  readonly inputs = [
    execIn(),
    dataIn('signal', 'Signal', 'signal', { default: { kind: 'ref', refType: 'signal', id: '' }, hint: 'lever_pulled' }),
    dataIn('payload', 'Payload', 'string', { optional: true, default: { kind: 'string', value: '' }, hint: 'Text the boards that hear it get as Payload' })
  ]
  readonly outputs = [execOut()];

  *execute(io: LogicNodeIO): LogicSteps {
    const signal = strOf(io.input('signal')).trim()
    if (signal) tell(io, yield* waitFor(io.env.services.emitSignal(signal, strOf(io.input('payload')))))
    else {
      io.issue('Emit Signal has no signal name')
      io.note('Skipped Emit Signal: empty signal name', 'fail')
    }
    yield* runPath('next')
  }
}

registerLogicNode(new EmitSignalNode(), 'builtin')
