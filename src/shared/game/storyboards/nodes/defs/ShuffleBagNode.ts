import { BUILTIN_BOARD_NODE_OWNER, registerBoardNode } from '../../../../extensions/nodes/registry'
import type { StoryWeightedOption } from '../../types'
import { WeightedOptionsNodeDef } from '../kinds/WeightedOptionsNodeDef'

export class ShuffleBagNode extends WeightedOptionsNodeDef {
  readonly id = 'shuffle_bag'
  readonly label = 'Shuffle Bag'
  readonly group = 'Flow & Logic'
  readonly subgroup = 'Random & Parallel'
  readonly badge = 'BAG'
  readonly description = 'Pick branches randomly without repeating until all are visited.'
  readonly tone = 'cyan'
  readonly icon = 'Shuffle'
  readonly order = 4
  readonly defaultData = {
    options: [
      { id: 'o1', label: 'Draw 1', weight: 1 },
      { id: 'o2', label: 'Draw 2', weight: 1 },
      { id: 'o3', label: 'Draw 3', weight: 1 }
    ]
  }
  readonly addLabel = 'Add path'
  readonly newOptionName = 'Path'
  readonly newOptionWeight = 1

  optionLabel(o: StoryWeightedOption, idx: number): string {
    return o.label.trim().slice(0, 20) || `Draw ${idx + 1}`
  }
}

registerBoardNode(new ShuffleBagNode(), BUILTIN_BOARD_NODE_OWNER)
