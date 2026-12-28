import { BUILTIN_BOARD_NODE_OWNER, registerBoardNode, type BoardPortSpec } from '../../../../extensions/nodes/registry'
import type { StoryNodeCategory } from '../../types'
import { StoryNodeDef } from '../StoryNodeDef'

export class ParallelNode extends StoryNodeDef {
  readonly id = 'parallel'
  readonly label = 'Parallel'
  readonly group = 'Flow & Logic'
  readonly subgroup = 'Random & Parallel'
  readonly badge = 'PAR'
  readonly description = 'Fires every connected side action immediately, then continues onward.'
  readonly tone = 'cyan'
  readonly icon = 'GitMerge'
  readonly order = 5
  readonly category: StoryNodeCategory = 'composite'
  readonly defaultData = {}
  readonly outputs: readonly BoardPortSpec[] = [
    {
      id: 'branches',
      label: 'Run Together',
      tone: 'cyan',
      ordered: true,
      addStepLabel: 'Add branch',
      hint: 'Connect non-blocking actions to fire together'
    },
    {
      id: 'next',
      label: 'Continue',
      tone: 'ok',
      hint: 'Continues onward immediately after firing the branches'
    }
  ]

  getOutputs(): BoardPortSpec[] {
    return [...this.outputs]
  }
}

registerBoardNode(new ParallelNode(), BUILTIN_BOARD_NODE_OWNER)
