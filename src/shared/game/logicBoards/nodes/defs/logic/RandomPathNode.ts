import { LogicNodeDef, execIn, registerLogicNode, type LogicNodeIO } from '../../../../../extensions/logicBoards/nodes'
import { numberValue, type MapOutputSpec } from '../../../../../graphTypes'
import { weightedIndex } from '../../../../../random'
import { InputRows } from '../../parts'
import { numOf } from '../../read'

const PATHS = new InputRows('Path', {
  type: { type: 'float' },
  default: numberValue('float', [1]),
  span: { min: 0, max: 100, step: 1 },
  hint: 'How often, against the other paths; 0 is never'
})

class RandomPathNode extends LogicNodeDef {
  readonly id = 'logic_random_path'
  readonly label = 'Random Path'
  readonly groupId = 'logic'
  readonly subgroupId = 'branching'
  readonly icon = 'Split'
  readonly tone = 'alert' as const
  readonly description = 'Picks one path at random and runs it. Give a path more weight to take it more often.'
  readonly order = 401.1
  readonly inputs = [execIn(), ...PATHS.inputs]
  readonly variadic = PATHS.variadic

  outputsFor(params: Record<string, unknown>): readonly MapOutputSpec[] {
    return PATHS.paths(params)
  }

  execute(io: LogicNodeIO): void {
    const ids = PATHS.idsOf(io)
    const picked = weightedIndex(ids.map((id) => numOf(io.input(id), 1)), io.env.random)
    if (picked < 0) {
      io.issue('Random Path: every path has a weight of 0')
      io.note('Random Path → none', 'fail')
      return
    }
    io.note(`Random Path → ${PATHS.label(picked)}`, 'pass')
    io.fire(PATHS.pathOf(ids[picked]))
  }
}

registerLogicNode(new RandomPathNode(), 'builtin')
