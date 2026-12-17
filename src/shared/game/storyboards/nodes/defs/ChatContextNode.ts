import { BUILTIN_BOARD_NODE_OWNER, registerBoardNode } from '../../../../extensions/nodes/registry'
import { LINKS_EXPORTS, type ExportFields } from '../../exports'
import type { ExposableFieldSpec } from '../../types'
import { StoryNodeDef } from '../StoryNodeDef'

export class ChatContextNode extends StoryNodeDef {
  readonly id = 'chat_context'
  readonly label = 'Chat Context'
  readonly group = 'Data & Chat'
  readonly subgroup = 'Chat Handoff'
  readonly badge = 'CTX'
  readonly description = 'Queue target Agent, Style, @entry refs, or director notes for the caller.'
  readonly tone = 'ok'
  readonly icon = 'MessageSquare'
  readonly order = 3019
  readonly defaultData = { agentId: '', style: '', attachRefs: [], directorNote: '' }
  readonly exports: ExportFields = { agentId: 'agent', attachRefs: LINKS_EXPORTS }
  readonly exposable: readonly ExposableFieldSpec[] = [
    { key: 'agentId', label: 'Target Chat Agent', kind: 'agent' },
    { key: 'directorNote', label: 'Director Guidance', kind: 'textarea' }
  ]
}

registerBoardNode(new ChatContextNode(), BUILTIN_BOARD_NODE_OWNER)
