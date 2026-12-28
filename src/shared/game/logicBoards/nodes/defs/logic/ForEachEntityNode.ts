import { LogicNodeDef, dataIn, dataOut, execIn, execOut, registerLogicNode, type LogicNodeIO } from '../../../../../extensions/logicBoards/nodes'
import { numberValue } from '../../../../../graphTypes'

class ForEachEntityNode extends LogicNodeDef {
  readonly id = 'logic_for_each_entity'
  readonly label = 'For Each Character'
  readonly groupId = 'logic'
  readonly subgroupId = 'loops'
  readonly icon = 'Repeat'
  readonly tone = 'alert' as const
  readonly description = 'Runs For Each once for every member of a Character Group, then fires After All.'
  readonly order = 403
  readonly inputs = [
    execIn(),
    dataIn('list', 'Group', 'entityList', { wireOnly: true, hint: 'Wire a Character Group (such as Get Party or Characters in Radius)' })
  ]
  readonly outputs = [
    execOut('loop', 'For Each', 'Runs once per member in the group'),
    dataOut('item', 'Current', 'entity', 'The current member on this step of the loop'),
    dataOut('index', 'Step Number', 'int', '0 for the first member, 1 for the second, and so on'),
    execOut('done', 'After All', 'Runs after every member has finished')
  ]

  execute(io: LogicNodeIO): void {
    const listVal = io.input('list')
    const ids = listVal?.kind === 'entityList' ? listVal.ids : []
    io.note(`For Each Entity (${ids.length} item${ids.length === 1 ? '' : 's'})`, 'info')
    for (let i = 0; i < ids.length; i++) {
      const info = io.env.services.getEntityInfo(ids[i])
      io.fire('loop', {
        item: { kind: 'entity', id: ids[i], position: info.position, hp: info.hp, maxHp: info.maxHp, name: info.name },
        index: numberValue('int', [i])
      })
    }
    io.fire('done')
  }
}

registerLogicNode(new ForEachEntityNode(), 'builtin')
