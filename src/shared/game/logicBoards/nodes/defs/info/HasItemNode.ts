import { dataIn, dataOut, execIn, execOut, registerLogicNode, type LogicNodeIO } from '../../../../../extensions/logicBoards/nodes'
import { numberValue, type GraphNodeResult } from '../../../../../graphTypes'
import { CheckNodeDef } from '../../kinds/CheckNodeDef'
import { boolOf, entityIdOf, numOf, strOf } from '../../read'

class HasItemNode extends CheckNodeDef {
  readonly id = 'logic_has_item'
  readonly label = 'Has Item'
  readonly groupId = 'info'
  readonly subgroupId = 'characters'
  readonly icon = 'Package'
  readonly tone = 'accent' as const
  readonly description = 'Runs Yes or No by whether Target carries Item, or any item with Tag. Has gives the same answer as a Bool.'
  readonly order = 311
  readonly inputs = [
    execIn(),
    dataIn('target', 'Target', 'entity', { wireOnly: true }),
    dataIn('item', 'Item', 'item', { optional: true, hint: 'Leave empty for any item with Tag' }),
    dataIn('tag', 'Tag', 'string', { optional: true, default: { kind: 'string', value: '' }, hint: 'Only an item with this tag' }),
    dataIn('equipped', 'Equipped', 'bool', { optional: true, default: numberValue('bool', [0]), hint: 'Only what is worn or wielded' }),
    dataIn('count', 'How Many', 'int', { optional: true, default: numberValue('int', [1]), span: { min: 1, max: 999, step: 1 }, hint: 'At least this many, all stacks together' })
  ]
  readonly conditions = ['hasItem']
  readonly outputs = [execOut('yes', 'Yes'), execOut('no', 'No'), dataOut('has', 'Has', 'bool')]

  evaluateData(io: LogicNodeIO): GraphNodeResult {
    const id = entityIdOf(io.input('target'))
    const item = strOf(io.input('item'))
    const tag = strOf(io.input('tag')).trim()
    if (!item && !tag) io.issue(`${this.label} has no Item or Tag picked`)
    const has = id && (item || tag) && io.env.services.hasItem(id, { item, tag, equipped: boolOf(io.input('equipped')), count: Math.max(1, Math.round(numOf(io.input('count'), 1))) })
    return { has: numberValue('bool', [has ? 1 : 0]) }
  }
}

registerLogicNode(new HasItemNode(), 'builtin')
