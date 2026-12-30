import { LogicNodeDef, dataIn, dataOut, execIn, execOut, registerLogicNode, type LogicNodeIO } from '../../../../../extensions/logicBoards/nodes'
import { numberValue } from '../../../../../graphTypes'
import { NodeMemory } from '../../parts'
import { strOf } from '../../read'

const DONE = new NodeMemory('order', 'Remembered As')

class InOrderNode extends LogicNodeDef {
  readonly id = 'logic_in_order'
  readonly label = 'In Order'
  readonly groupId = 'logic'
  readonly subgroupId = 'guards'
  readonly icon = 'Waypoints'
  readonly tone = 'alert' as const
  readonly description =
    'For levers, runes or notes that have to be used in the right order: each run is one Step. Right while they come as Order lists them, Finished at the last, Wrong at any other, which starts it over. How far it got is kept on the World Save.'
  readonly order = 405.2
  readonly inputs = [
    execIn(),
    dataIn('order', 'Order', 'string', { default: { kind: 'string', value: '' }, hint: 'The steps with commas between: red, blue, green' }),
    dataIn('step', 'Step', 'string', { default: { kind: 'string', value: '' }, hint: 'The one used now, such as On Trigger’s Payload' }),
    DONE.input
  ]
  readonly outputs = [
    execOut('right', 'Right', 'More steps to go'),
    execOut('finished', 'Finished', 'The last step of the order'),
    execOut('wrong', 'Wrong', 'It starts over'),
    execOut('already', 'Already Finished'),
    dataOut('done', 'Steps Done', 'int')
  ]

  execute(io: LogicNodeIO): void {
    const plain = (text: string) => text.trim().toLowerCase()
    const order = strOf(io.input('order')).split(',').map(plain).filter(Boolean)
    if (!order.length) {
      io.issue(`${this.label} has no Order to follow`)
      return
    }
    const before = Number(DONE.read(io)) || 0
    const step = plain(strOf(io.input('step')))
    const already = before >= order.length
    const right = !already && order[before] === step
    const done = already ? before : right ? before + 1 : 0
    if (!already) DONE.keep(io, done)
    const port = already ? 'already' : !right ? 'wrong' : done === order.length ? 'finished' : 'right'
    io.note(`"${step}" → ${this.outputs.find((o) => o.id === port)?.label} (${done} of ${order.length})`, already || right ? 'pass' : 'fail')
    io.fire(port, { done: numberValue('int', [done]) })
  }
}

registerLogicNode(new InOrderNode(), 'builtin')
