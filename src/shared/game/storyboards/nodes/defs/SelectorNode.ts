import { BUILTIN_BOARD_NODE_OWNER, registerBoardNode, type BoardPortSpec } from '../../../../extensions/nodes/registry'
import type { StoryNodeCategory } from '../../types'
import { StoryNodeDef } from '../StoryNodeDef'

export class SelectorNode extends StoryNodeDef {
  readonly id = 'selector'
  readonly label = 'Try Until One Passes'
  readonly group = 'Flow & Logic'
  readonly subgroup = 'Branching & Routing'
  readonly badge = 'TRY'
  readonly description = 'Tries each connected option from top to bottom until the first one succeeds.'
  readonly tone = 'cyan'
  readonly icon = 'GitFork'
  readonly order = 1
  readonly category: StoryNodeCategory = 'composite'
  readonly defaultData = {}
  readonly outputs: readonly BoardPortSpec[] = [
    {
      id: 'try',
      label: 'Try in Order',
      tone: 'cyan',
      ordered: true,
      addStepLabel: 'Add option',
      hint: 'Connect options to try in order; drag up or down to change priority'
    },
    {
      id: 'fallback',
      label: 'If All Fail',
      tone: 'alert',
      hint: 'Runs only when every option above failed'
    }
  ]

  getOutputs(): BoardPortSpec[] {
    return [...this.outputs]
  }
}

registerBoardNode(new SelectorNode(), BUILTIN_BOARD_NODE_OWNER)
