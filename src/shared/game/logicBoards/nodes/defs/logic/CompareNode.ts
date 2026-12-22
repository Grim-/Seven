import { LogicNodeDef, dataIn, dataOut, registerLogicNode, type LogicNodeIO } from '../../../../../extensions/logicBoards/nodes'
import { numberValue, type GraphNodeResult } from '../../../../../graphTypes'
import { numOf, strOf } from '../../read'

class CompareNode extends LogicNodeDef {
  readonly id = 'logic_compare'
  readonly label = 'Compare'
  readonly groupId = 'logic'
  readonly subgroupId = 'compare'
  readonly icon = 'Scale'
  readonly tone = 'cyan' as const
  readonly description = 'Compare two numbers (==, !=, >, >=, <, <=) and output a Bool.'
  readonly order = 240
  readonly inputs = [
    dataIn('a', 'A', 'float', { default: numberValue('float', [0]) }),
    dataIn('b', 'B', 'float', { default: numberValue('float', [0]) }),
    dataIn('op', 'Operator', 'string', {
      default: { kind: 'string', value: '>=' },
      choices: [
        { value: '==', label: '=' },
        { value: '!=', label: '≠' },
        { value: '>', label: '>' },
        { value: '>=', label: '≥' },
        { value: '<', label: '<' },
        { value: '<=', label: '≤' }
      ]
    })
  ]
  readonly outputs = [dataOut('result', 'Result', 'bool')]

  evaluateData(io: LogicNodeIO): GraphNodeResult {
    const a = numOf(io.input('a'), 0)
    const b = numOf(io.input('b'), 0)
    const op = strOf(io.input('op'), '>=').trim()
    const ok =
      op === '==' || op === 'eq' ? a === b
        : op === '!=' || op === 'neq' ? a !== b
        : op === '>' || op === 'gt' ? a > b
        : op === '<' || op === 'lt' ? a < b
        : op === '<=' || op === 'lte' ? a <= b
        : a >= b
    return { result: numberValue('bool', [ok ? 1 : 0]) }
  }
}

registerLogicNode(new CompareNode(), 'builtin')
