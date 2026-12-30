import { dataIn, dataOut, execIn, execOut, registerLogicNode, type LogicNodeIO } from '../../../../../extensions/logicBoards/nodes'
import { numberValue, type GraphNodeResult } from '../../../../../graphTypes'
import { CheckNodeDef } from '../../kinds/CheckNodeDef'
import { Choices, type Choice } from '../../parts'
import { strOf } from '../../read'

interface TextComparison extends Choice {
  holds(a: string, b: string): boolean
}

const OPERATOR = new Choices<TextComparison>('op', 'Operator', [
  { value: 'is', label: 'is', holds: (a, b) => a === b },
  { value: 'is_not', label: 'is not', holds: (a, b) => a !== b },
  { value: 'contains', label: 'contains', holds: (a, b) => a.includes(b) },
  { value: 'starts_with', label: 'starts with', holds: (a, b) => a.startsWith(b) }
])

class CompareTextNode extends CheckNodeDef {
  protected readonly answer = 'result'
  readonly id = 'logic_compare_text'
  readonly label = 'Compare Text'
  readonly groupId = 'logic'
  readonly subgroupId = 'compare'
  readonly icon = 'Scale'
  readonly tone = 'cyan' as const
  readonly description =
    'Compares words, such as a Day Phase, a Stance, a Weather or a flag’s Text, and runs Yes or No. Capitals make no difference. Result gives the same answer as a Bool.'
  readonly order = 241
  readonly inputs = [
    execIn(),
    dataIn('a', 'Text', 'string', { default: { kind: 'string', value: '' } }),
    OPERATOR.input,
    dataIn('b', 'Other Text', 'string', { default: { kind: 'string', value: '' }, hint: 'night' })
  ]
  readonly outputs = [execOut('yes', 'Yes'), execOut('no', 'No'), dataOut('result', 'Result', 'bool')]

  evaluateData(io: LogicNodeIO): GraphNodeResult {
    const text = (port: string) => strOf(io.input(port)).trim().toLowerCase()
    return { result: numberValue('bool', [OPERATOR.picked(io)?.holds(text('a'), text('b')) ? 1 : 0]) }
  }
}

registerLogicNode(new CompareTextNode(), 'builtin')
