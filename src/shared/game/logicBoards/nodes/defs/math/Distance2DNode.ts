import { LogicNodeDef, dataIn, dataOut, registerLogicNode, type LogicNodeIO } from '../../../../../extensions/logicBoards/nodes'
import { numberValue, type GraphNodeResult } from '../../../../../graphTypes'
import { numOf } from '../../read'

class Distance2DNode extends LogicNodeDef {
  readonly id = 'logic_distance2d'
  readonly label = 'Distance 2D'
  readonly groupId = 'math'
  readonly subgroupId = 'vectors'
  readonly icon = 'Ruler'
  readonly tone = 'cyan' as const
  readonly description = 'Euclidean distance between two Vector2 positions.'
  readonly order = 232
  readonly inputs = [
    dataIn('a', 'A', 'vec2', { default: numberValue('vec2', [0, 0]) }),
    dataIn('b', 'B', 'vec2', { default: numberValue('vec2', [0, 0]) })
  ]
  readonly outputs = [dataOut('distance', 'Distance', 'float')]

  evaluateData(io: LogicNodeIO): GraphNodeResult {
    const a = io.input('a')
    const b = io.input('b')
    return { distance: numberValue('float', [Math.hypot(numOf(a, 0, 0) - numOf(b, 0, 0), numOf(a, 0, 1) - numOf(b, 0, 1))]) }
  }
}

registerLogicNode(new Distance2DNode(), 'builtin')
