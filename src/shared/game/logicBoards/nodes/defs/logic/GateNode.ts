import { LogicNodeDef, dataIn, execIn, execOut, registerLogicNode, type LogicNodeIO } from '../../../../../extensions/logicBoards/nodes'
import { numberValue, type MapInputSpec } from '../../../../../graphTypes'
import { NodeMemory } from '../../parts'
import { boolOf } from '../../read'

const MEMORY = new NodeMemory('gate', 'Gate Key')

/** An event input that moves the gate, and where it leaves it. */
interface GateMove {
  readonly port: MapInputSpec
  after(open: boolean): boolean
}

const MOVES: readonly GateMove[] = [
  { port: execIn('open', 'Open', 'Opens the gate'), after: () => true },
  { port: execIn('close', 'Close', 'Closes the gate'), after: () => false },
  { port: execIn('toggle', 'Toggle', 'Opens it when closed, closes it when open'), after: (open) => !open }
]

class GateNode extends LogicNodeDef {
  readonly id = 'logic_gate'
  readonly label = 'Gate'
  readonly groupId = 'logic'
  readonly subgroupId = 'guards'
  readonly icon = 'DoorOpen'
  readonly tone = 'alert' as const
  readonly description = 'Lets Run through only while it is open. Open, Close and Toggle move it, and it stays that way on the World Save.'
  readonly order = 407
  readonly inputs = [
    execIn('exec', 'Run', 'Goes through when the gate is open'),
    ...MOVES.map((m) => m.port),
    dataIn('starts', 'Starts Open', 'bool', { default: numberValue('bool', [1]) }),
    MEMORY.input
  ]
  readonly outputs = [execOut('next', 'Open', 'Runs when Run comes in and the gate is open'), execOut('shut', 'Closed', 'Runs when Run comes in and the gate is closed')]

  execute(io: LogicNodeIO, inPort: string): void {
    const kept = MEMORY.read(io)
    const open = kept === undefined ? boolOf(io.input('starts'), true) : Boolean(kept)
    const move = MOVES.find((m) => m.port.id === inPort)
    if (move) {
      const now = move.after(open)
      MEMORY.keep(io, now)
      io.note(`Gate is ${now ? 'open' : 'closed'}`, 'info')
      return
    }
    io.note(`Gate → ${open ? 'Open' : 'Closed'}`, open ? 'pass' : 'fail')
    io.fire(open ? 'next' : 'shut')
  }
}

registerLogicNode(new GateNode(), 'builtin')
