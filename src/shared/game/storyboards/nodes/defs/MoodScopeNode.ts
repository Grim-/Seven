import { BUILTIN_BOARD_NODE_OWNER, registerBoardNode, type BoardPortSpec } from '../../../../extensions/nodes/registry'
import type { ExposableFieldSpec } from '../../types'
import { DecoratorNodeDef } from '../kinds/DecoratorNodeDef'

export class MoodScopeNode extends DecoratorNodeDef {
  readonly id = 'mood_scope'
  readonly label = 'Mood / Audio Scope'
  readonly group = 'Story & Stage'
  readonly subgroup = 'Stage & Audio'
  readonly badge = 'SCOPE'
  readonly description = 'Apply MoodGlow and/or ambient track for the child branch.'
  readonly icon = 'CloudRain'
  readonly order = 1007
  readonly defaultData = { moodPreset: 'hearth', moodStrength: 0.35, ambientTrack: '' }
  readonly exposable: readonly ExposableFieldSpec[] = [{ key: 'ambientTrack', label: 'Audio Track', kind: 'audio' }]

  getOutputs(): BoardPortSpec[] {
    return [
      { id: 'body', label: 'Inside Scope', tone: 'cyan' },
      { id: 'exit', label: 'On Exit', tone: 'default' }
    ]
  }
}

registerBoardNode(new MoodScopeNode(), BUILTIN_BOARD_NODE_OWNER)
