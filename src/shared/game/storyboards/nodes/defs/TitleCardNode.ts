import { BUILTIN_BOARD_NODE_OWNER, registerBoardNode } from '../../../../extensions/nodes/registry'
import { STAGE_EXPORTS, type ExportFields } from '../../exports'
import type { ExposableFieldSpec } from '../../types'
import { StoryNodeDef } from '../StoryNodeDef'

export class TitleCardNode extends StoryNodeDef {
  readonly id = 'title_card'
  readonly label = 'Title Card'
  readonly group = 'Story & Stage'
  readonly subgroup = 'Scenes & Prose'
  readonly stage = true
  readonly badge = 'ACT'
  readonly description = 'Full-screen illustrated Act/Chapter title + subtitle card.'
  readonly tone = 'accent'
  readonly icon = 'Type'
  readonly order = 3001
  readonly defaultData = { subtitle: 'Act I', caption: '' }
  readonly exports: ExportFields = STAGE_EXPORTS
  readonly exposable: readonly ExposableFieldSpec[] = [
    { key: 'subtitle', label: 'Eyebrow / Act', kind: 'text' },
    { key: 'caption', label: 'Tagline', kind: 'text' },
    { key: 'image', label: 'Backdrop Art', kind: 'art' },
    { key: 'frameImage', label: 'Frame Art', kind: 'art' },
    { key: 'overlayImage', label: 'Foreground Overlay', kind: 'art' }
  ]
}

registerBoardNode(new TitleCardNode(), BUILTIN_BOARD_NODE_OWNER)
