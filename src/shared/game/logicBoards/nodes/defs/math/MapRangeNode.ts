import { LogicNodeDef, dataIn, dataOut, registerLogicNode, type LogicNodeIO } from '../../../../../extensions/logicBoards/nodes'
import { numberValue, type GraphNodeResult } from '../../../../../graphTypes'
import { numOf } from '../../read'

class MapRangeNode extends LogicNodeDef {
  readonly id = 'logic_map_range'
  readonly label = 'Map Range'
  readonly groupId = 'math'
  readonly subgroupId = 'arithmetic'
  readonly icon = 'ArrowRightLeft'
  readonly tone = 'cyan' as const
  readonly description = 'Turns a number from one range into another and never past its ends: damage that falls off with distance, a price that rises with fame.'
  readonly order = 211.5
  readonly inputs = [
    dataIn('value', 'Value', 'float', { default: numberValue('float', [0]) }),
    dataIn('from', 'From', 'float', { default: numberValue('float', [0]), hint: 'Here Result is At From' }),
    dataIn('to', 'To', 'float', { default: numberValue('float', [10]), hint: 'Here Result is At To' }),
    dataIn('atFrom', 'At From', 'float', { default: numberValue('float', [0]) }),
    dataIn('atTo', 'At To', 'float', { default: numberValue('float', [1]) })
  ]
  readonly outputs = [dataOut('result', 'Result', 'float')]

  evaluateData(io: LogicNodeIO): GraphNodeResult {
    const from = numOf(io.input('from'))
    const to = numOf(io.input('to'), 10)
    const atFrom = numOf(io.input('atFrom'))
    const atTo = numOf(io.input('atTo'), 1)
    const value = numOf(io.input('value'))
    // A range with no width has only its ends.
    const share = from === to ? Number(value >= to) : Math.min(1, Math.max(0, (value - from) / (to - from)))
    return { result: numberValue('float', [atFrom + (atTo - atFrom) * share]) }
  }
}

registerLogicNode(new MapRangeNode(), 'builtin')
