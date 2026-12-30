import { dataIn, dataOut, execIn, execOut, registerLogicNode, type LogicNodeIO } from '../../../../../extensions/logicBoards/nodes'
import { numberValue, type GraphNodeResult } from '../../../../../graphTypes'
import { CheckNodeDef } from '../../kinds/CheckNodeDef'
import { isFilled } from '../../read'

class IsSetNode extends CheckNodeDef {
  protected readonly answer = 'set'
  readonly id = 'logic_is_set'
  readonly label = 'Is Set'
  readonly groupId = 'logic'
  readonly subgroupId = 'compare'
  readonly icon = 'CircleDashed'
  readonly tone = 'cyan' as const
  readonly description =
    'Runs Yes when what is wired in holds anything, No when it was left empty: a property nobody filled in, blank text, a Group with nobody in it. Set gives the same answer as a Bool.'
  readonly order = 240.1
  readonly inputs = [execIn(), dataIn('value', 'Value', 'any', { wireOnly: true, optional: true, hint: 'Wire anything' })]
  readonly outputs = [execOut('yes', 'Yes'), execOut('no', 'No'), dataOut('set', 'Set', 'bool')]

  evaluateData(io: LogicNodeIO): GraphNodeResult {
    return { set: numberValue('bool', [isFilled(io.input('value')) ? 1 : 0]) }
  }
}

registerLogicNode(new IsSetNode(), 'builtin')
