import { LogicNodeDef, dataIn, execIn, execOut, registerLogicNode, type LogicNodeIO } from '../../../../../extensions/logicBoards/nodes'
import { numberValue } from '../../../../../graphTypes'
import { targetOf, tell } from '../../parts'
import { numOf, strOf } from '../../read'

class PayNode extends LogicNodeDef {
  readonly id = 'logic_pay'
  readonly label = 'Pay'
  readonly groupId = 'actions'
  readonly subgroupId = 'inventory'
  readonly icon = 'Coins'
  readonly tone = 'accent' as const
  readonly description = 'Asks Target for gold, an Item or both. With all of it they hand it over and Paid runs; short of any of it, nothing is taken and Can’t Pay runs.'
  readonly order = 510.1
  readonly inputs = [
    execIn(),
    dataIn('target', 'Target', 'entity', { wireOnly: true }),
    dataIn('gold', 'Gold', 'int', { default: numberValue('int', [0]), span: { min: 0, max: 9999, step: 1 } }),
    dataIn('item', 'Item', 'item', { optional: true, hint: 'Leave empty to ask for gold alone' }),
    dataIn('count', 'How Many', 'int', { default: numberValue('int', [1]), span: { min: 1, max: 999, step: 1 }, hint: 'Of that Item' })
  ]
  readonly outputs = [execOut('paid', 'Paid', 'Also when nothing is asked for: it is free'), execOut('short', 'Can’t Pay')]

  execute(io: LogicNodeIO): void {
    const target = targetOf(io, this.label)
    const price = {
      gold: Math.max(0, Math.round(numOf(io.input('gold')))),
      item: strOf(io.input('item')),
      count: Math.max(1, Math.round(numOf(io.input('count'), 1)))
    }
    if (target && !price.gold && !price.item) {
      io.note('Free: nothing is asked for', 'pass')
      io.fire('paid')
      return
    }
    io.fire(target && tell(io, io.env.services.pay(target, price)).paid ? 'paid' : 'short')
  }
}

registerLogicNode(new PayNode(), 'builtin')
