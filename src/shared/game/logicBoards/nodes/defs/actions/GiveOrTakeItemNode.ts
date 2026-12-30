import { LogicNodeDef, dataIn, execIn, execOut, registerLogicNode, type LogicNodeIO } from '../../../../../extensions/logicBoards/nodes'
import { numberValue } from '../../../../../graphTypes'
import { ROLLS_IN, runPiecesOn, targetsIn, targetsOf } from '../../parts'
import { numOf, strOf } from '../../read'

class GiveOrTakeItemNode extends LogicNodeDef {
  readonly id = 'logic_modify_inventory'
  readonly label = 'Give or Take Item'
  readonly groupId = 'actions'
  readonly subgroupId = 'inventory'
  readonly icon = 'Package'
  readonly tone = 'accent' as const
  readonly description = 'Gives Target Count of an Item, gold or both, or takes the Item from them. With a Group, from or to each member.'
  readonly order = 510
  readonly pieces = ['action.giveItem', 'action.takeItem']
  readonly inputs = [
    execIn(),
    targetsIn('One character or object, or a Group: then each of them gets, or gives up, all of it'),
    dataIn('item', 'Item', 'item'),
    dataIn('count', 'Count', 'int', { default: numberValue('int', [1]), span: { min: 1, max: 999, step: 1 } }),
    dataIn('action', 'Action', 'string', {
      default: { kind: 'string', value: 'give' },
      choices: [
        { value: 'give', label: 'Give' },
        { value: 'take', label: 'Take' }
      ]
    }),
    dataIn('gold', 'Gold', 'int', { optional: true, default: numberValue('int', [0]), span: { min: 0, max: 9999, step: 1 }, hint: 'When giving: gold given too' }),
    ROLLS_IN
  ]
  readonly outputs = [execOut()]

  execute(io: LogicNodeIO): void {
    runPiecesOn(io, targetsOf(io, this.label), () => {
      const item = strOf(io.input('item'))
      const count = String(Math.max(1, Math.round(numOf(io.input('count'), 1))))
      const taking = strOf(io.input('action'), 'give') === 'take'
      const gold = taking ? 0 : Math.max(0, Math.round(numOf(io.input('gold'), 0)))
      if (!item && !gold) {
        io.issue(`${this.label} has nothing to ${taking ? 'take' : 'give'}`)
        return null
      }
      return { defs: [taking ? { type: 'action.takeItem', item, count } : { type: 'action.giveItem', item, count, gold: String(gold) }] }
    })
    io.fire('next')
  }
}

registerLogicNode(new GiveOrTakeItemNode(), 'builtin')
