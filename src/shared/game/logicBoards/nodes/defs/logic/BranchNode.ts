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
  readonly description = 'Checks a True / False condition and runs If True or If False.'
  readonly order = 401
  readonly inputs = [
    execIn(),
    dataIn('condition', 'Condition', 'bool', { default: numberValue('bool', [1]), hint: 'True / False check deciding which path runs' })
  ]
  readonly outputs = [
    execOut('true', 'If True', 'Runs when Condition is true'),
    execOut('false', 'If False', 'Runs when Condition is false')
  ]

  execute(io: LogicNodeIO): void {
    const cond = boolOf(io.input('condition'), false)
    io.note(`Branch → ${cond ? 'True' : 'False'}`, cond ? 'pass' : 'fail')
    io.fire(cond ? 'true' : 'false')
  }
}

registerLogicNode(new BranchNode(), 'builtin')
