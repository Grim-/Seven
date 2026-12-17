import { BUILTIN_BOARD_NODE_OWNER, registerBoardNode } from '../../../../extensions/nodes/registry'
import type { ExposableFieldSpec } from '../../types'
import { DecoratorNodeDef } from '../kinds/DecoratorNodeDef'

export class DelayNode extends DecoratorNodeDef {
  readonly id = 'delay'
  readonly label = 'Delay / Hold'
  readonly group = 'Story & Stage'
  readonly subgroup = 'Stage & Audio'
  readonly stage = true
  readonly badge = 'WAIT'
  readonly description = 'Pause for N ms (or display a subtle hold caption) before continuing.'
  readonly icon = 'Timer'
  readonly order = 1005
  readonly defaultData = { durationMs: 900, caption: '' }
  readonly exposable: readonly ExposableFieldSpec[] = [
    { key: 'durationMs', label: 'Hold Duration (ms)', kind: 'number' },
    { key: 'caption', label: 'Hold Caption', kind: 'text' }
  ]
}

registerBoardNode(new DelayNode(), BUILTIN_BOARD_NODE_OWNER)
