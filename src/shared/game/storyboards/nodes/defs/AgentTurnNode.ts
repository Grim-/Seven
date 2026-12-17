import { BUILTIN_BOARD_NODE_OWNER, registerBoardNode } from '../../../../extensions/nodes/registry'
import { STAGE_EXPORTS, type ExportFields } from '../../exports'
import { StoryNodeDef } from '../StoryNodeDef'

export class AgentTurnNode extends StoryNodeDef {
  readonly id = 'agent_turn'
  readonly label = 'Live Agent Turn'
  readonly group = 'Data & Chat'
  readonly subgroup = 'Agent & Model'
  readonly stage = true
  readonly badge = 'AGENT'
  readonly description =
    'Sends a prompt (with {{var}} and @refs) to the agent in a live session, streams their reply and tool calls (e.g. sheet_write), captures outputs into variables, and continues the graph.'
  readonly tone = 'cyan'
  readonly icon = 'Bot'
  readonly order = 3018
  readonly defaultData = {
    agentId: '',
    prompt: 'Respond to the player based on {{char_concept}}.',
    outputVar: 'agent_reply',
    outputSheetVar: 'created_sheet',
    autoLoadModel: true,
    autoContinue: false,
    allowFollowUp: true,
    recordToChronicle: true
  }
  readonly exports: ExportFields = { ...STAGE_EXPORTS, agentId: 'agent' }
}

registerBoardNode(new AgentTurnNode(), BUILTIN_BOARD_NODE_OWNER)
