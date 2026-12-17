import { BUILTIN_BOARD_NODE_OWNER, registerBoardNode, type BoardPortSpec } from '../../../../extensions/nodes/registry'
import type { ExposableFieldSpec, StoryNodeData } from '../../types'
import { DecoratorNodeDef } from '../kinds/DecoratorNodeDef'

export class ChanceNode extends DecoratorNodeDef {
  readonly id = 'chance'
  readonly label = 'Chance %'
  readonly group = 'Flow & Logic'
  readonly subgroup = 'Guards & Limits'
  readonly badge = '%'
  readonly description = 'Run Hit with X% probability, otherwise route to Miss.'
  readonly icon = 'Percent'
  readonly order = 1004
  readonly defaultData = { percent: 50 }
  readonly exposable: readonly ExposableFieldSpec[] = [{ key: 'percent', label: 'Success Chance %', kind: 'number' }]

  getOutputs(data: StoryNodeData): BoardPortSpec[] {
    const pct = Math.max(0, Math.min(100, data.percent ?? 50))
    return [
      { id: 'hit', label: `Hit (${pct}%)`, tone: 'ok' },
      { id: 'miss', label: `Miss (${100 - pct}%)`, tone: 'alert' }
    ]
  }
}

registerBoardNode(new ChanceNode(), BUILTIN_BOARD_NODE_OWNER)
