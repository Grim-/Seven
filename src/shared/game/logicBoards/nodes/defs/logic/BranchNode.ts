import { LogicNodeDef, dataIn, execIn, execOut, registerLogicNode, type LogicNodeIO } from '../../../../../extensions/logicBoards/nodes'
import { numberValue } from '../../../../../graphTypes'
import { boolOf } from '../../read'

class BranchNode extends LogicNodeDef {
  readonly id = 'logic_branch'
  readonly label = 'Branch'
  readonly groupId = 'logic'
  readonly subgroupId = 'branching'
  readonly icon = 'GitBranch'
  readonly tone = 'alert' as const
  readonly description = 'Routes execution to True or False based on a Bool condition.'
  readonly order = 401
  readonly inputs = [
    execIn(),
    dataIn('condition', 'Condition', 'bool', { default: numberValue('bool', [1]) })
  ]
  readonly outputs = [
    execOut('true', 'True'),
    execOut('false', 'False')
  ]

  execute(io: LogicNodeIO): void {
    const cond = boolOf(io.input('condition'), false)
    io.note(`Branch → ${cond ? 'True' : 'False'}`, cond ? 'pass' : 'fail')
    io.fire(cond ? 'true' : 'false')
  }
}

registerLogicNode(new BranchNode(), 'builtin')
