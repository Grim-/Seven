import { BoardNodeDef, type BoardPortSpec, type BoardTone } from '../../../extensions/nodes/registry'
import { interactivePropPorts } from '../stageElements'
import type { StoryNodeCategory, StoryNodeData } from '../types'

/**
 * A node Seven ships for its boards: one class per file in `./defs/`, registered with
 * `registerBoardNode(new XNode(), BUILTIN_BOARD_NODE_OWNER)`. Its run code lives in the engine runner
 * (`engine/storyboards/nodes/`) and the headless runner (`shared/game/headlessGraph/`), keyed by its id.
 */
export abstract class StoryNodeDef extends BoardNodeDef {
  abstract readonly subgroup: string
  abstract readonly badge: string
  abstract readonly description: string
  abstract readonly tone: BoardTone
  /** Place in the Add Node menu order (see `catalog/index.ts`). */
  abstract readonly order: number
  readonly category: StoryNodeCategory = 'leaf'

  /** Next, then one port per branching stage prop. */
  getOutputs(data: StoryNodeData): BoardPortSpec[] {
    return [{ id: 'next', label: 'Next', tone: 'default' }, ...interactivePropPorts(data.props, data.lines?.map((l) => l.props))]
  }
}
