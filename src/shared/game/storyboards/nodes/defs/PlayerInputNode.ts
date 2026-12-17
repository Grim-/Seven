import { BUILTIN_BOARD_NODE_OWNER, registerBoardNode } from '../../../../extensions/nodes/registry'
import { STAGE_EXPORTS, type ExportFields } from '../../exports'
import type { ExposableFieldSpec } from '../../types'
import { StoryNodeDef } from '../StoryNodeDef'

export class PlayerInputNode extends StoryNodeDef {
  readonly id = 'player_input'
  readonly label = 'Question / Input'
  readonly group = 'Story & Stage'
  readonly subgroup = 'Player & Cards'
  readonly stage = true
  readonly badge = 'ASK'
  readonly description = 'Prompt the player (text, choice pills, or slider) and store into {{var}}.'
  readonly tone = 'accent'
  readonly icon = 'CircleQuestionMark'
  readonly order = 3008
  readonly defaultData = { varName: 'answer', text: 'Choose your path:', inputMode: 'choices', choiceOptions: ['Option A', 'Option B'], min: 1, max: 10 }
  readonly exports: ExportFields = STAGE_EXPORTS
  readonly exposable: readonly ExposableFieldSpec[] = [
    { key: 'varName', label: 'Save to Variable', kind: 'flag' },
    { key: 'text', label: 'Question Prompt', kind: 'textarea' }
  ]
}

registerBoardNode(new PlayerInputNode(), BUILTIN_BOARD_NODE_OWNER)
