import { BUILTIN_BOARD_NODE_OWNER, registerBoardNode } from '../../../../extensions/nodes/registry'
import type { ExposableFieldSpec } from '../../types'
import { StoryNodeDef } from '../StoryNodeDef'

export class ChronicleNoteNode extends StoryNodeDef {
  readonly id = 'chronicle_note'
  readonly label = 'Chronicle Note'
  readonly group = 'Data & Chat'
  readonly subgroup = 'Variables & Chronicle'
  readonly badge = 'LOG'
  readonly description = 'Silently record a formatted beat (with {{var}}) into the Chronicle.'
  readonly tone = 'ok'
  readonly icon = 'FileText'
  readonly order = 3016
  readonly defaultData = { text: '' }
  readonly exposable: readonly ExposableFieldSpec[] = [{ key: 'text', label: 'Chronicle Entry', kind: 'textarea' }]
}

registerBoardNode(new ChronicleNoteNode(), BUILTIN_BOARD_NODE_OWNER)
