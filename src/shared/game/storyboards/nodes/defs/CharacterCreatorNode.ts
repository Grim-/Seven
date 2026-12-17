import { BUILTIN_BOARD_NODE_OWNER, registerBoardNode } from '../../../../extensions/nodes/registry'
import { STAGE_EXPORTS, type ExportFields } from '../../exports'
import { StoryNodeDef } from '../StoryNodeDef'

export class CharacterCreatorNode extends StoryNodeDef {
  readonly id = 'character_creator'
  readonly label = 'Character Sheet Walkthrough'
  readonly group = 'Story & Stage'
  readonly subgroup = 'Player & Cards'
  readonly stage = true
  readonly badge = 'FORGE'
  readonly description = 'Guided step-by-step Character Sheet creation walkthrough (Identity & Portrait, Calling, Stats, Gear) that saves a real sheet.'
  readonly tone = 'accent'
  readonly icon = 'WandSparkles'
  readonly order = 3010
  readonly defaultData = { assignTarget: 'player', creatorSteps: ['identity', 'calling', 'stats', 'gear'] }
  readonly exports: ExportFields = STAGE_EXPORTS
}

registerBoardNode(new CharacterCreatorNode(), BUILTIN_BOARD_NODE_OWNER)
