import { BUILTIN_BOARD_NODE_OWNER, registerBoardNode } from '../../../../extensions/nodes/registry'
import { anyNodeExports } from '../../catalog'
import { STORYBOARD_EXPORTS, type ExportFields } from '../../exports'
import type { StoryNodeCategory } from '../../types'
import { StoryNodeDef } from '../StoryNodeDef'

export class SubStoryboardNode extends StoryNodeDef {
  readonly id = 'sub_storyboard'
  readonly label = 'Sub-Graph'
  readonly group = 'Flow & Logic'
  readonly subgroup = 'Modular Graphs'
  readonly category: StoryNodeCategory = 'composite'
  readonly subGraph = true
  readonly badge = 'SUB'
  readonly description = 'Chain into another Storyboard by ID to keep graphs modular.'
  readonly tone = 'cyan'
  readonly icon = 'Layers'
  readonly order = 6
  readonly defaultData = { storyboardId: '' }
  // Overrides patch child nodes of another board, so they may hold any node's fields.
  readonly exports: ExportFields = { storyboardId: STORYBOARD_EXPORTS, nodeOverrides: { values: { fields: anyNodeExports } } }
}

registerBoardNode(new SubStoryboardNode(), BUILTIN_BOARD_NODE_OWNER)
