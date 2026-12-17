import { BUILTIN_BOARD_NODE_OWNER, registerBoardNode } from '../../../../extensions/nodes/registry'
import type { ExposableFieldSpec } from '../../types'
import { StoryNodeDef } from '../StoryNodeDef'

export class SetVarNode extends StoryNodeDef {
  readonly id = 'set_var'
  readonly label = 'Set Variables'
  readonly group = 'Data & Chat'
  readonly subgroup = 'Variables & Chronicle'
  readonly badge = 'VAR'
  readonly description = 'Set, toggle, clear, or add/subtract one or more variables/counters in a batch.'
  readonly tone = 'ok'
  readonly icon = 'Variable'
  readonly order = 3013
  readonly defaultData = { varName: 'score', varOp: 'set', varValue: '1', varOps: [{ varName: 'score', varOp: 'set', varValue: '1' }] }
  readonly exposable: readonly ExposableFieldSpec[] = [
    { key: 'varName', label: 'Variable Name', kind: 'flag' },
    { key: 'varValue', label: 'Value / Delta', kind: 'text' }
  ]
}

registerBoardNode(new SetVarNode(), BUILTIN_BOARD_NODE_OWNER)
