import { BUILTIN_BOARD_NODE_OWNER, registerBoardNode } from '../../../../extensions/nodes/registry'
import type { StoryWeightedOption } from '../../types'
import { WeightedOptionsNodeDef } from '../kinds/WeightedOptionsNodeDef'

export class RandomBranchNode extends WeightedOptionsNodeDef {
  readonly id = 'random_branch'
  readonly label = 'Random Selector'
  readonly group = 'Flow & Logic'
  readonly subgroup = 'Random & Parallel'
  readonly badge = 'RAND'
  readonly description = 'Pick one of N weighted branches at random.'
  readonly tone = 'cyan'
  readonly icon = 'Dices'
  readonly order = 3
  readonly defaultData = {
    options: [
      { id: 'o1', label: 'Path A', weight: 50 },
      { id: 'o2', label: 'Path B', weight: 50 }
    ]
  }
  readonly addLabel = 'Add branch'
  readonly newOptionName = 'Branch'
  readonly newOptionWeight = 10

  optionLabel(o: StoryWeightedOption, idx: number): string {
    return `${o.label.trim().slice(0, 16) || `Opt ${idx + 1}`} (${Math.max(1, o.weight)}w)`
  }
}

registerBoardNode(new RandomBranchNode(), BUILTIN_BOARD_NODE_OWNER)
