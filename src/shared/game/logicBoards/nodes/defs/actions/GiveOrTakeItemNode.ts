import { LogicNodeDef, dataIn, execIn, execOut, registerLogicNode, type LogicNodeIO } from '../../../../../extensions/logicBoards/nodes'
import { numberValue } from '../../../../../graphTypes'
import { entityIdOf, numOf, strOf } from '../../read'

class GiveOrTakeItemNode extends LogicNodeDef {
  readonly id = 'logic_modify_inventory'
  readonly label = 'Give or Take Item'
  readonly groupId = 'actions'
  readonly subgroupId = 'inventory'
  readonly icon = 'Package'
  readonly tone = 'accent' as const
  readonly description = 'Add or remove Count of a catalog Item on the wired Target entity.'
  readonly order = 510
  readonly inputs = [
    execIn(),
    dataIn('target', 'Target', 'entity', { wireOnly: true }),
    dataIn('item', 'Item', 'item'),
    dataIn('count', 'Count', 'int', { default: numberValue('int', [1]), span: { min: 1, max: 999, step: 1 } }),
    dataIn('action', 'Action', 'string', {
      default: { kind: 'string', value: 'give' },
      choices: [
        { value: 'give', label: 'Give' },
        { value: 'take', label: 'Take' }
      ]
    })
  ]
  readonly outputs = [execOut()]

  execute(io: LogicNodeIO): void {
    const targetId = entityIdOf(io.input('target'))
    if (!targetId) {
      io.issue('Give / Take Item requires a wired Target entity')
      io.note('Skipped Inventory: Target is unwired', 'fail')
      io.fire('next')
      return
    }
    io.note(
      io.env.services.modifyInventory(
        targetId,
        strOf(io.input('item')),
        Math.round(numOf(io.input('count'), 1)),
        strOf(io.input('action'), 'give')
      ),
      'pass'
    )
    io.fire('next')
  }
}

registerLogicNode(new GiveOrTakeItemNode(), 'builtin')
