import { LogicNodeDef, execIn, execOut, registerLogicNode, runOneOf, type LogicNodeIO, type LogicSteps } from '../../../../../extensions/logicBoards/nodes'
import { drawFromBag } from '../../../../../random'
import { NodeMemory } from '../../parts'

const BAG = new NodeMemory('shuffle', 'Shuffle Key')

class ShuffleNode extends LogicNodeDef {
  readonly id = 'logic_shuffle'
  readonly label = 'Shuffle'
  readonly groupId = 'logic'
  readonly subgroupId = 'branching'
  readonly icon = 'Shuffle'
  readonly tone = 'alert' as const
  readonly description = 'Runs one of its steps each time, in a random order, and none of them twice until all have run. What has run is kept on the World Save.'
  readonly order = 402.1
  readonly inputs = [execIn(), BAG.input]
  readonly outputs = [execOut('then', 'One Of', 'Connect as many steps as you want', { ordered: true, addStepLabel: 'Add step' })];

  *execute(io: LogicNodeIO): LogicSteps {
    const all = Array.from({ length: io.stepsOn('then') }, (_, i) => i)
    // Kept as `<how many steps>:<those still to run>`: with steps added or taken away it starts over.
    const [count, left] = String(BAG.read(io) ?? '').split(':')
    const draw = drawFromBag(all, count === String(all.length) && left ? left.split(',').map(Number) : [], io.env.random)
    if (!draw) return
    BAG.keep(io, `${all.length}:${draw.left.join(',')}`)
    io.note(`Shuffle → step ${draw.picked + 1} of ${all.length}`, 'pass')
    yield* runOneOf('then', draw.picked)
  }
}

registerLogicNode(new ShuffleNode(), 'builtin')
