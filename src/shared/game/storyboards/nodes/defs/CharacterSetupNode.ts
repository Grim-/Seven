import { BUILTIN_BOARD_NODE_OWNER, registerBoardNode } from '../../../../extensions/nodes/registry'
import { SHEETS_EXPORTS, STAGE_EXPORTS, type ExportFields } from '../../exports'
import { StoryNodeDef } from '../StoryNodeDef'

export class CharacterSetupNode extends StoryNodeDef {
  readonly id = 'character_setup'
  readonly label = 'Character Picker'
  readonly group = 'Story & Stage'
  readonly subgroup = 'Player & Cards'
  readonly stage = true
  readonly badge = 'PICK'
  readonly description = 'Pick a Character Sheet (assign as Player, Party Member, or any {{var}} like rival/starter) or forge a custom persona.'
  readonly tone = 'accent'
  readonly icon = 'UserPlus'
  readonly order = 3009
  readonly defaultData = {
    allowPresets: true,
    allowAgentSynthesis: true,
    allowSheetWalkthrough: false,
    assignTarget: 'player',
    promptPlaceholder: 'Describe who you are, your calling, or the role you want to play…'
  }
  readonly exports: ExportFields = { ...STAGE_EXPORTS, presetSheets: SHEETS_EXPORTS, pinnedSheets: SHEETS_EXPORTS, excludeSheets: SHEETS_EXPORTS }
}

registerBoardNode(new CharacterSetupNode(), BUILTIN_BOARD_NODE_OWNER)
