import { BUILTIN_BOARD_NODE_OWNER, registerBoardNode, type BoardPortSpec } from '../../../../extensions/nodes/registry'
import { BACKDROP_EXPORTS, SHEET_EXPORTS, type ExportFields } from '../../exports'
import type { ExposableFieldSpec } from '../../types'
import { StoryNodeDef } from '../StoryNodeDef'

export class ChatHandoffNode extends StoryNodeDef {
  readonly id = 'chat_handoff'
  readonly label = 'Launch Chat'
  readonly group = 'Data & Chat'
  readonly subgroup = 'Chat Handoff'
  readonly badge = 'GO'
  readonly description =
    'Start or continue a chat (Default, Tabletop, Cinema) or jump into Play View — picks the agent and characters, overrides the agent prompt (append / prepend / replace) with the Return Directive, and sends an optional first message.'
  readonly tone = 'ok'
  readonly icon = 'MessageSquare'
  readonly order = 3020
  readonly defaultData = {
    openingPrompt: '',
    includeChronicle: true,
    targetView: 'current',
    handoffSendMode: 'send',
    newSession: true,
    promptMode: 'append'
  }
  readonly exports: ExportFields = { agentId: 'agent', playerSheetRef: SHEET_EXPORTS, agentSheetRef: SHEET_EXPORTS, chatBackdrop: BACKDROP_EXPORTS }
  readonly exposable: readonly ExposableFieldSpec[] = [
    { key: 'openingPrompt', label: 'Return Directive', kind: 'textarea' },
    { key: 'agentId', label: 'Agent Hint', kind: 'agent' },
    { key: 'targetWorldId', label: 'Target World', kind: 'world' }
  ]

  /** The board ends here: no outputs. */
  getOutputs(): BoardPortSpec[] {
    return []
  }
}

registerBoardNode(new ChatHandoffNode(), BUILTIN_BOARD_NODE_OWNER)
