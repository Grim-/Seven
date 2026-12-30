import { LogicNodeDef, type LogicNodeIO } from '../../../../extensions/logicBoards/nodes'
import type { GraphNodeResult } from '../../../../graphTypes'
import { boolOf } from '../read'

/**
 * A yes-or-no question: run it and it goes down one of two paths, or read its Bool output without running it.
 * A node gives its ports and `evaluateData`; the answer is the output named by `answer`.
 */
export abstract class CheckNodeDef extends LogicNodeDef {
  /** The Bool output holding the answer. */
  protected readonly answer: string = 'has'
  /** The path taken on a yes, and on a no. */
  protected readonly paths: readonly [yes: string, no: string] = ['yes', 'no']

  abstract evaluateData(io: LogicNodeIO): GraphNodeResult

  /** What came of it, for the run's trace. */
  protected says(_out: GraphNodeResult, passed: boolean): string {
    const path = this.outputs.find((o) => o.id === this.paths[passed ? 0 : 1])
    return `${this.label} → ${path?.label ?? passed}`
  }

  execute(io: LogicNodeIO): void {
    const out = this.evaluateData(io)
    const passed = boolOf(out[this.answer] ?? null)
    io.note(this.says(out, passed), passed ? 'pass' : 'fail')
    // A roll stays what was rolled; anything else is looked up again by whoever reads it later.
    io.fire(this.paths[passed ? 0 : 1], this.rolls ? out : undefined)
  }
}
