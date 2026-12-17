import { BUILTIN_BOARD_NODE_OWNER, registerBoardNode } from '../../../../extensions/nodes/registry'
import { SHEET_EXPORTS, type ExportFields } from '../../exports'
import type { ExposableFieldSpec } from '../../types'
import { StoryNodeDef } from '../StoryNodeDef'

export class DialogueNode extends StoryNodeDef {
  readonly id = 'dialogue'
  readonly label = 'Play View Dialogue'
  readonly group = 'World & Triggers'
  readonly subgroup = 'Encounters & Shops'
  readonly waitsForScreen = true
  readonly badge = 'TALK'
  readonly description = 'Slide into Play View Hades dialogue with a speaker.'
  readonly tone = 'ok'
  readonly icon = 'MessageCircle'
  readonly order = 4017
  readonly defaultData = { speakerRef: '', openingLine: '' }
  readonly exports: ExportFields = { speakerRef: SHEET_EXPORTS }
  readonly exposable: readonly ExposableFieldSpec[] = [
    { key: 'speakerRef', label: 'Speaker', kind: 'actor' },
    { key: 'openingLine', label: 'Opening Line', kind: 'textarea' }
  ]
}

registerBoardNode(new DialogueNode(), BUILTIN_BOARD_NODE_OWNER)
