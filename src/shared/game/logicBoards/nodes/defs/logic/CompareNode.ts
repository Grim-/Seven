import { dataIn, dataOut, execIn, execOut, registerLogicNode, type LogicNodeIO } from '../../../../../extensions/logicBoards/nodes'
import { numberValue, type GraphNodeResult } from '../../../../../graphTypes'
import { CheckNodeDef } from '../../kinds/CheckNodeDef'
import { Choices, type Choice } from '../../parts'
import { numOf } from '../../read'

interface NumberComparison extends Choice {
  holds(a: number, b: number): boolean
}

const OPERATOR = new Choices<NumberComparison>(
  'op',
  'Operator',
  [
    { value: '==', label: '=', word: 'eq', holds: (a, b) => a === b },
    { value: '!=', label: '≠', word: 'neq', holds: (a, b) => a !== b },
    { value: '>', label: '>', word: 'gt', holds: (a, b) => a > b },
    { value: '>=', label: '≥', word: 'gte', holds: (a, b) => a >= b },
    { value: '<', label: '<', word: 'lt', holds: (a, b) => a < b },
    { value: '<=', label: '≤', word: 'lte', holds: (a, b) => a <= b }
  ],
  '>='
)

class CompareNode extends CheckNodeDef {
  protected readonly answer = 'result'
  readonly id = 'logic_compare'
  readonly label = 'Compare'
  readonly groupId = 'logic'
  readonly subgroupId = 'compare'
  readonly icon = 'Scale'
  readonly tone = 'cyan' as const
  readonly description = 'Compares two numbers and runs Yes or No. Result gives the same answer as a Bool.'
  readonly order = 240
  readonly inputs = [
    execIn(),
    dataIn('a', 'A', 'float', { default: numberValue('float', [0]) }),
    OPERATOR.input,
    dataIn('b', 'B', 'float', { default: numberValue('float', [0]) })
  ]
  readonly outputs = [execOut('yes', 'Yes'), execOut('no', 'No'), dataOut('result', 'Result', 'bool')]

  evaluateData(io: LogicNodeIO): GraphNodeResult {
    return { result: numberValue('bool', [OPERATOR.picked(io)?.holds(numOf(io.input('a')), numOf(io.input('b'))) ? 1 : 0]) }
  }
}

registerLogicNode(new CompareNode(), 'builtin')
