import { LogicNodeDef, dataIn, execIn, execOut, registerLogicNode, type LogicNodeIO } from '../../../../../extensions/logicBoards/nodes'
import { strOf } from '../../read'

class CallLogicBoardNode extends LogicNodeDef {
  readonly id = 'logic_call_board'
  readonly label = 'Call Logic Board'
  readonly groupId = 'boards'
  readonly subgroupId = 'boards'
  readonly icon = 'Workflow'
  readonly tone = 'cyan' as const
  readonly description = 'Run another Logic Board (or re-enter this board for a next-floor loop).'
  readonly order = 422
  readonly inputs = [
    execIn(),
    dataIn('board', 'Logic Board', 'logicBoard')
  ]
  readonly outputs = [execOut('done', 'Done')]

  execute(io: LogicNodeIO): void {
    const id = strOf(io.input('board')).trim()
    if (!id) {
      io.issue('Call Logic Board has no board selected')
      io.note('Skipped Call Logic Board: no board selected', 'fail')
    } else {
      io.note(io.env.services.callLogicBoard(id, {}), 'pass')
    }
    io.fire('done')
  }
}

registerLogicNode(new CallLogicBoardNode(), 'builtin')
