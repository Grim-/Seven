import type { BoardPortSpec, BoardTone } from '../../../../extensions/nodes/registry'
import type { StoryNodeCategory, StoryNodeData } from '../../types'
import { StoryNodeDef } from '../StoryNodeDef'

/** A check that leaves by True or False. */
export abstract class ConditionNodeDef extends StoryNodeDef {
  readonly category: StoryNodeCategory = 'condition'
  readonly group = 'Conditions'
  readonly tone: BoardTone = 'alert'

  getOutputs(_data: StoryNodeData): BoardPortSpec[] {
    return [
      { id: 'true', label: 'True', tone: 'ok' },
      { id: 'false', label: 'False', tone: 'alert' }
    ]
  }
}
