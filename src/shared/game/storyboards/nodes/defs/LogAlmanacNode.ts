import { BUILTIN_BOARD_NODE_OWNER, registerBoardNode } from '../../../../extensions/nodes/registry'
import { SHEET_EXPORTS, type ExportFields } from '../../exports'
import { StoryNodeDef } from '../StoryNodeDef'

export class LogAlmanacNode extends StoryNodeDef {
  readonly id = 'log_almanac'
  readonly label = 'Log Almanac / Chronicle'
  readonly group = 'World & Triggers'
  readonly subgroup = 'World State'
  readonly badge = 'ALMANAC'
  readonly description = 'Post a lasting historical entry to the World Almanac and Board.'
  readonly tone = 'ok'
  readonly icon = 'BookOpen'
  readonly order = 4005
  readonly defaultData = { text: '' }
  readonly exports: ExportFields = { actorRef: SHEET_EXPORTS }
}

registerBoardNode(new LogAlmanacNode(), BUILTIN_BOARD_NODE_OWNER)
