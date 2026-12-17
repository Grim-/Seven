import { BUILTIN_BOARD_NODE_OWNER, registerBoardNode } from '../../../../extensions/nodes/registry'
import { SHEET_EXPORTS, STAGE_EXPORTS, type ExportFields } from '../../exports'
import type { ExposableFieldSpec } from '../../types'
import { StoryNodeDef } from '../StoryNodeDef'

export class CharacterCardNode extends StoryNodeDef {
  readonly id = 'character_card'
  readonly label = 'Character Splash Card'
  readonly group = 'Story & Stage'
  readonly subgroup = 'Comic & Visuals'
  readonly stage = true
  readonly badge = 'SPLASH'
  readonly description = 'Full-bleed Hades / Borderlands / Manga character introduction card pulled live from a Character Sheet, NPC, or Player.'
  readonly tone = 'accent'
  readonly icon = 'SquareUserRound'
  readonly order = 3004
  readonly defaultData = { splashStyle: 'hades', epithet: '', caption: '', traitChips: [] }
  readonly exports: ExportFields = { ...STAGE_EXPORTS, speakerSheet: SHEET_EXPORTS }
  readonly exposable: readonly ExposableFieldSpec[] = [
    { key: 'speakerSheet', label: 'Character / Actor', kind: 'actor' },
    { key: 'speakerName', label: 'Display Name Override', kind: 'text' },
    { key: 'epithet', label: 'Epithet / Role', kind: 'text' },
    { key: 'caption', label: 'Tagline / Bio', kind: 'textarea' },
    { key: 'speakerImage', label: 'Portrait Override', kind: 'art' },
    { key: 'image', label: 'Backdrop Art', kind: 'art' }
  ]
}

registerBoardNode(new CharacterCardNode(), BUILTIN_BOARD_NODE_OWNER)
