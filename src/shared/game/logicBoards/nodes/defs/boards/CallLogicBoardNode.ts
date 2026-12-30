import { LogicNodeDef, dataIn, execIn, execOut, registerLogicNode, runPath, waitFor, type LogicBoardFinder, type LogicNodeIO, type LogicSteps } from '../../../../../extensions/logicBoards/nodes'
import { inlineKey, propertyInputs, type GraphValue, type MapInputSpec } from '../../../../../graphTypes'
import { strOf } from '../../read'

/** The input setting a property of the called board, apart from the node's own inputs whatever the property is called. */
const givenPort = (property: string) => `set:${property}`

class CallLogicBoardNode extends LogicNodeDef {
  readonly id = 'logic_call_board'
  readonly label = 'Call Logic Board'
  readonly groupId = 'boards'
  readonly subgroupId = 'boards'
  readonly icon = 'Workflow'
  readonly tone = 'cyan' as const
  readonly description = 'Run another Logic Board (or re-enter this board for a next-floor loop). Its inputs are the exposed properties of the board picked on it, each starting at its default.'
  readonly order = 422
  readonly inputs = [
    execIn(),
    dataIn('board', 'Logic Board', 'logicBoard')
  ]
  readonly outputs = [execOut('done', 'Done', 'Runs once the called board has finished')]

  constructor(private readonly find: LogicBoardFinder = () => null) {
    super()
  }

  amongBoards(find: LogicBoardFinder): LogicNodeDef {
    return new CallLogicBoardNode(find)
  }

  /** The exposed properties of the board with this id, as their own inputs. */
  private propertiesOf(id: unknown): MapInputSpec[] {
    const board = typeof id === 'string' && id.trim() ? this.find(id.trim()) : null
    return board ? propertyInputs(board) : []
  }

  inputsFor(params: Record<string, unknown>): readonly MapInputSpec[] {
    return this.propertiesOf(params[inlineKey('board')] ?? params.board).map((p) => ({ ...p, id: givenPort(p.id) }))
  }

  *execute(io: LogicNodeIO): LogicSteps {
    const id = strOf(io.input('board')).trim()
    if (!id) {
      io.issue('Call Logic Board has no board selected')
      io.note('Skipped Call Logic Board: no board selected', 'fail')
    } else {
      const given: Record<string, GraphValue> = {}
      for (const p of this.propertiesOf(id)) {
        const value = io.input(givenPort(p.id))
        if (value) given[p.id] = value
      }
      const called = yield* waitFor(io.env.services.callLogicBoard(id, given))
      if (!called.ok) io.issue(called.summary)
      io.note(called.summary, called.ok ? 'pass' : 'fail')
    }
    yield* runPath('done')
  }
}

registerLogicNode(new CallLogicBoardNode(), 'builtin')
