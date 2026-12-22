import { LogicNodeDef, dataIn, dataOut, registerLogicNode, type LogicNodeIO } from '../../../../../extensions/logicBoards/nodes'
import { numberValue, type GraphNodeResult } from '../../../../../graphTypes'
import { numOf } from '../../read'

class AddVec2Node extends LogicNodeDef {
  readonly id = 'logic_vec2_add'
  readonly label = 'Add Vector2'
  readonly groupId = 'math'
  readonly subgroupId = 'vectors'
  readonly icon = 'Move'
  readonly tone = 'cyan' as const
  readonly description = 'Add an offset Vector2 to a base position.'
  readonly order = 231
  readonly inputs = [
    dataIn('a', 'A', 'vec2', { default: numberValue('vec2', [0, 0]) }),
    dataIn('b', 'Offset', 'vec2', { default: numberValue('vec2', [0, 0]) })
  ]
  readonly outputs = [dataOut('result', 'Result', 'vec2')]

  evaluateData(io: LogicNodeIO): GraphNodeResult {
    const a = io.input('a')
    const b = io.input('b')
    return { result: numberValue('vec2', [numOf(a, 0, 0) + numOf(b, 0, 0), numOf(a, 0, 1) + numOf(b, 0, 1)]) }
  }
}

registerLogicNode(new AddVec2Node(), 'builtin')
