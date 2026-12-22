import { LogicNodeDef, dataIn, dataOut, execIn, execOut, registerLogicNode, type LogicNodeIO } from '../../../../../extensions/logicBoards/nodes'
import { numberValue } from '../../../../../graphTypes'

class ForEachEntityNode extends LogicNodeDef {
  readonly id = 'logic_for_each_entity'
  readonly label = 'For Each Entity'
  readonly groupId = 'logic'
  readonly subgroupId = 'loops'
  readonly icon = 'Repeat'
  readonly tone = 'alert' as const
  readonly description = 'Runs Loop Body once for every Entity in an Entity List, then fires Done.'
  readonly order = 403
  readonly inputs = [
    execIn(),
    dataIn('list', 'Entities', 'entityList', { wireOnly: true })
  ]
  readonly outputs = [
    execOut('loop', 'Loop Body'),
    dataOut('item', 'Entity', 'entity'),
    dataOut('index', 'Index', 'int'),
    execOut('done', 'Done')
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
