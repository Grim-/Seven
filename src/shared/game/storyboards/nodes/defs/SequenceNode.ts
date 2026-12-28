import { BUILTIN_BOARD_NODE_OWNER, registerBoardNode, type BoardPortSpec } from '../../../../extensions/nodes/registry'
import type { StoryNodeCategory } from '../../types'
import { StoryNodeDef } from '../StoryNodeDef'

export class SequenceNode extends StoryNodeDef {
  readonly id = 'sequence'
  readonly label = 'Sequence'
  readonly group = 'Flow & Logic'
  readonly subgroup = 'Branching & Routing'
  readonly badge = 'SEQ'
  readonly description = 'Runs connected steps in order from top to bottom (stops if a step fails), then runs After All.'
  readonly tone = 'cyan'
  readonly icon = 'ListOrdered'
  readonly order = 0
  readonly category: StoryNodeCategory = 'composite'
  readonly defaultData = {}
  readonly outputs: readonly BoardPortSpec[] = [
    {
      id: 'then',
      label: 'Then',
      tone: 'cyan',
      ordered: true,
      addStepLabel: 'Add step',
      hint: 'Connect steps in any number; drag steps up or down to change run order'
    },
    {
      id: 'done',
      label: 'After All',
      tone: 'ok',
      hint: 'Runs after every step above has finished'
    }
  ]

  getOutputs(): BoardPortSpec[] {
    return [...this.outputs]
  }
}

registerBoardNode(new SequenceNode(), BUILTIN_BOARD_NODE_OWNER)
