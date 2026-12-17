import { BUILTIN_BOARD_NODE_OWNER, registerBoardNode } from '../../../../extensions/nodes/registry'
import { STAGE_EXPORTS, type ExportFields } from '../../exports'
import type { ExposableFieldSpec } from '../../types'
import { StoryNodeDef } from '../StoryNodeDef'

export class CurtainNode extends StoryNodeDef {
  readonly id = 'curtain'
  readonly label = 'Curtain'
  readonly group = 'Story & Stage'
  readonly subgroup = 'Scenes & Prose'
  readonly stage = true
  readonly badge = 'CURTAIN'
  readonly description = 'Fade to black, fade in, or atmospheric caption card.'
  readonly tone = 'accent'
  readonly icon = 'Film'
  readonly order = 3000
  readonly defaultData = { curtainMode: 'fade_black', durationMs: 800, caption: '' }
  readonly exports: ExportFields = STAGE_EXPORTS
  readonly exposable: readonly ExposableFieldSpec[] = [
    { key: 'caption', label: 'Caption', kind: 'text' },
    { key: 'durationMs', label: 'Duration (ms)', kind: 'number' },
    { key: 'image', label: 'Held Still Art', kind: 'art' }
  ]
}

registerBoardNode(new CurtainNode(), BUILTIN_BOARD_NODE_OWNER)
