import { BUILTIN_BOARD_NODE_OWNER, registerBoardNode } from '../../../../extensions/nodes/registry'
import { STAGE_EXPORTS, type ExportFields } from '../../exports'
import type { ExposableFieldSpec } from '../../types'
import { StoryNodeDef } from '../StoryNodeDef'

export class ComicPanelNode extends StoryNodeDef {
  readonly id = 'comic_panel'
  readonly label = 'Comic / Manga Page'
  readonly group = 'Story & Stage'
  readonly subgroup = 'Comic & Visuals'
  readonly stage = true
  readonly badge = 'COMIC'
  readonly description = 'Multi-panel illustrated comic/manga page with speech/shout/thought bubbles, SFX stamps, and panel-by-panel reveal.'
  readonly tone = 'accent'
  readonly icon = 'LayoutGrid'
  readonly order = 3005
  readonly defaultData = {
    comicLayout: 'strip_3',
    revealMode: 'sequential',
    comicPanels: [
      { id: 'p1', bubbleStyle: 'narration', text: '' },
      { id: 'p2', bubbleStyle: 'speech', text: '' },
      { id: 'p3', bubbleStyle: 'shout', text: '', sfxStamp: 'SLASH!' }
    ]
  }
  readonly exports: ExportFields = STAGE_EXPORTS
  readonly exposable: readonly ExposableFieldSpec[] = [
    { key: 'image', label: 'Page Background', kind: 'art' },
    { key: 'caption', label: 'Page Header', kind: 'text' }
  ]
}

registerBoardNode(new ComicPanelNode(), BUILTIN_BOARD_NODE_OWNER)
