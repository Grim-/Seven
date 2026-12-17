import { BUILTIN_BOARD_NODE_OWNER, registerBoardNode } from '../../../../extensions/nodes/registry'
import { STAGE_EXPORTS, type ExportFields } from '../../exports'
import { StoryNodeDef } from '../StoryNodeDef'

export class EnsureModelNode extends StoryNodeDef {
  readonly id = 'ensure_model'
  readonly label = 'Model Spool-Up Gate'
  readonly group = 'Data & Chat'
  readonly subgroup = 'Agent & Model'
  readonly stage = true
  readonly badge = 'MODEL'
  readonly description = 'Checks that the target agent/local model is loaded and ready — shows a live model loader gate and waits until ready before advancing.'
  readonly tone = 'cyan'
  readonly icon = 'Cpu'
  readonly order = 3017
  readonly defaultData = {
    agentId: '',
    autoLoadModel: true,
    skipIfReady: true,
    autoContinue: true,
    caption: 'Preparing the AI model before the scene begins…'
  }
  readonly exports: ExportFields = STAGE_EXPORTS
}

registerBoardNode(new EnsureModelNode(), BUILTIN_BOARD_NODE_OWNER)
