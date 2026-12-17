import { BUILTIN_BOARD_NODE_OWNER, registerBoardNode, type BoardPortSpec } from '../../../../extensions/nodes/registry'
import { SHEET_EXPORTS, type ExportFields } from '../../exports'
import { StoryNodeDef } from '../StoryNodeDef'

export class CharSaveRollNode extends StoryNodeDef {
  readonly id = 'char_save_roll'
  readonly label = 'Saving Throw'
  readonly group = 'Character Actions'
  readonly subgroup = 'Checks & Saves'
  readonly badge = 'SAVE'
  readonly description = 'Force a character Saving Throw vs DC and branch to Pass or Fail.'
  readonly tone = 'accent'
  readonly icon = 'Flag'
  readonly order = 5010
  readonly defaultData = { actorRef: '@player', checkId: 'dexterity', dc: 13 }
  readonly exports: ExportFields = { checkId: 'check', actorRef: SHEET_EXPORTS }

  getOutputs(): BoardPortSpec[] {
    return [
      { id: 'pass', label: 'Saved', tone: 'ok' },
      { id: 'fail', label: 'Failed', tone: 'alert' }
    ]
  }
}

registerBoardNode(new CharSaveRollNode(), BUILTIN_BOARD_NODE_OWNER)
