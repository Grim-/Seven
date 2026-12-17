import { BUILTIN_BOARD_NODE_OWNER, registerBoardNode } from '../../../../extensions/nodes/registry'
import type { ExposableFieldSpec } from '../../types'
import { StoryNodeDef } from '../StoryNodeDef'

export class AtmosphereNode extends StoryNodeDef {
  readonly id = 'atmosphere'
  readonly label = 'Atmosphere'
  readonly group = 'Story & Stage'
  readonly subgroup = 'Stage & Audio'
  readonly badge = 'MOOD'
  readonly description = 'Shift weather VFX, MoodGlow lighting, or ambient audio.'
  readonly tone = 'ok'
  readonly icon = 'CloudRain'
  readonly order = 3015
  readonly defaultData = { weather: 'clear', moodPreset: 'none', moodStrength: 0.35 }
  readonly exposable: readonly ExposableFieldSpec[] = [
    { key: 'weather', label: 'Weather', kind: 'weather' },
    { key: 'ambientTrack', label: 'Audio Track', kind: 'audio' }
  ]
}

registerBoardNode(new AtmosphereNode(), BUILTIN_BOARD_NODE_OWNER)
