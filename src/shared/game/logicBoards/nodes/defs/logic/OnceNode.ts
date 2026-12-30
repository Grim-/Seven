import { LogicNodeDef, execIn, execOut, registerLogicNode, type LogicNodeIO } from '../../../../../extensions/logicBoards/nodes'
import { NodeMemory } from '../../parts'

const MEMORY = new NodeMemory('once', 'Once Key')

class OnceNode extends LogicNodeDef {
  readonly id = 'logic_once'
  readonly label = 'Once'
  readonly groupId = 'logic'
  readonly subgroupId = 'guards'
  readonly icon = 'Sparkles'
  readonly tone = 'alert' as const
  readonly description = 'Runs First Time only once in a World Save; every later visit runs Already Ran. Nodes given the same Once Key share it.'
  readonly order = 405
  readonly inputs = [execIn(), MEMORY.input]
  readonly outputs = [
    execOut('first', 'First Time'),
    execOut('already', 'Already Ran')
  ]

  execute(io: LogicNodeIO): void {
    const already = Boolean(MEMORY.read(io))
    if (!already) MEMORY.keep(io, true)
    io.note(`Once → ${already ? 'Already Ran' : 'First Time'}`, already ? 'info' : 'pass')
    io.fire(already ? 'already' : 'first')
  }
}

registerLogicNode(new OnceNode(), 'builtin')
