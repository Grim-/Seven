import { LogicNodeDef, dataIn, execIn, execOut, registerLogicNode, type LogicNodeIO } from '../../../../../extensions/logicBoards/nodes'
import { strOf } from '../../read'

class EmitSignalNode extends LogicNodeDef {
  readonly id = 'logic_emit_signal'
  readonly label = 'Emit Signal'
  readonly groupId = 'boards'
  readonly subgroupId = 'signals'
  readonly icon = 'Radio'
  readonly tone = 'alert' as const
  readonly description = 'Broadcast a named World Signal so any listening Logic Boards react immediately.'
  readonly order = 420
  readonly inputs = [
    execIn(),
    dataIn('signal', 'Signal', 'signal', { default: { kind: 'ref', refType: 'signal', id: '' }, hint: 'lever_pulled' }),
    dataIn('payload', 'Payload', 'string', { optional: true, default: { kind: 'string', value: '' } })
  ]
  readonly outputs = [execOut()]

  execute(io: LogicNodeIO): void {
    const sig = strOf(io.input('signal')).trim()
    const payload = strOf(io.input('payload'))
    if (!sig) {
      io.issue('Emit Signal has no signal name')
      io.note('Skipped Emit Signal: empty signal name', 'fail')
    } else {
      io.note(io.env.services.emitSignal(sig, payload), 'pass')
    }
    io.fire('next')
  }
}

registerLogicNode(new EmitSignalNode(), 'builtin')
