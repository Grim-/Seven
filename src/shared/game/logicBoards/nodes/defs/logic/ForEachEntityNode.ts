import { LogicNodeDef, dataIn, dataOut, execIn, execOut, registerLogicNode, runPath, runTurn, type LogicNodeIO, type LogicSteps } from '../../../../../extensions/logicBoards/nodes'
import { numberValue } from '../../../../../graphTypes'
import { entityValue, groupOf } from '../../read'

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
  ];

  *execute(io: LogicNodeIO): LogicSteps {
    const ids = groupOf(io.input('list'))
    io.note(`For Each (${ids.length} member${ids.length === 1 ? '' : 's'})`, 'info')
    for (let i = 0; i < ids.length; i++) {
      if (!(yield* runTurn('loop', { item: entityValue(io, ids[i]), index: numberValue('int', [i]) }))) break
    }
    yield* runPath('done')
  }
}

registerLogicNode(new ForEachEntityNode(), 'builtin')
