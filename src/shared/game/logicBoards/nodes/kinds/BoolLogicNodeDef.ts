import { LogicNodeDef, dataIn, dataOut, type LogicNodeIO } from '../../../../extensions/logicBoards/nodes'
import { numberValue, type GraphNodeResult, type MapInputSpec } from '../../../../graphTypes'
import { boolOf } from '../read'

/** Bools in, one Bool out: a node gives its id, label, description, order and `fn`; `super(true)` for one input. */
export abstract class BoolLogicNodeDef extends LogicNodeDef {
  readonly groupId = 'logic'
  readonly subgroupId = 'compare'
  readonly icon = 'GitMerge'
  readonly tone = 'cyan' as const
  readonly inputs: readonly MapInputSpec[]
  readonly outputs = [dataOut('result', 'Result', 'bool')]

  /** `unary`: takes one input (In) instead of A and B. */
  constructor(unary = false) {
    super()
    this.inputs = unary
      ? [dataIn('a', 'In', 'bool', { default: numberValue('bool', [0]) })]
      : [dataIn('a', 'A', 'bool', { default: numberValue('bool', [0]) }), dataIn('b', 'B', 'bool', { default: numberValue('bool', [0]) })]
  }

  protected abstract fn(a: boolean, b: boolean): boolean

  evaluateData(io: LogicNodeIO): GraphNodeResult {
    return { result: numberValue('bool', [this.fn(boolOf(io.input('a')), boolOf(io.input('b'))) ? 1 : 0]) }
  }
}
