import { BUILTIN_BOARD_NODE_OWNER, registerBoardNode } from '../../../../extensions/nodes/registry'
import type { ExposableFieldSpec } from '../../types'
import { StoryNodeDef } from '../StoryNodeDef'

export class UnlockKnowledgeNode extends StoryNodeDef {
  readonly id = 'unlock_knowledge'
  readonly label = 'Reveal Knowledge / Lore'
  readonly group = 'World & Triggers'
  readonly subgroup = 'World State'
  readonly badge = 'LORE'
  readonly description = 'Reveal a World Knowledge / Codex entry and record it in the journal.'
  readonly tone = 'ok'
  readonly icon = 'BookOpen'
  readonly order = 4006
  readonly defaultData = { knowledgeKey: '', text: '' }
  readonly exposable: readonly ExposableFieldSpec[] = [
    { key: 'knowledgeKey', label: 'Knowledge Key', kind: 'flag' },
    { key: 'text', label: 'Codex Toast', kind: 'textarea' }
  ]
}

registerBoardNode(new UnlockKnowledgeNode(), BUILTIN_BOARD_NODE_OWNER)
