import { LogicNodeDef, dataIn, dataOut, type LogicNodeIO } from '../../../../extensions/logicBoards/nodes'
import { numberValue, type GraphNodeResult, type MapInputSpec } from '../../../../graphTypes'
import { numOf } from '../read'

/** Two numbers in, one out: a node gives its id, label, description, order, `op`, and B's default to `super`. */
export abstract class BinaryMathNodeDef extends LogicNodeDef {
  readonly groupId = 'math'
  readonly subgroupId = 'arithmetic'
  readonly icon = 'Calculator'
  readonly tone = 'cyan' as const
  readonly inputs: readonly MapInputSpec[]
  readonly outputs = [dataOut('result', 'Result', 'float')]

  /** `defaultB`: what B holds until it is set or wired. */
  constructor(defaultB: number) {
    super()
    this.inputs = [
      dataIn('a', 'A', 'float', { default: numberValue('float', [0]), span: { min: -1000, max: 1000, step: 0.1 } }),
      dataIn('b', 'B', 'float', { default: numberValue('float', [defaultB]), span: { min: -1000, max: 1000, step: 0.1 } })
    ]
  }

  protected abstract op(a: number, b: number): number

  evaluateData(io: LogicNodeIO): GraphNodeResult {
    const res = this.op(numOf(io.input('a'), 0), numOf(io.input('b'), 0))
    return { result: numberValue('float', [Number.isFinite(res) ? res : 0]) }
  }
}
