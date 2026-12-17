import { BUILTIN_BOARD_NODE_OWNER, registerBoardNode } from '../../../../extensions/nodes/registry'
import type { ExposableFieldSpec } from '../../types'
import { StoryNodeDef } from '../StoryNodeDef'

export class AudioCueNode extends StoryNodeDef {
  readonly id = 'audio_cue'
  readonly label = 'Audio / Music Cue'
  readonly group = 'Story & Stage'
  readonly subgroup = 'Stage & Audio'
  readonly badge = 'AUDIO'
  readonly description = 'Start, switch, or stop background music / ambient audio.'
  readonly tone = 'ok'
  readonly icon = 'Music'
  readonly order = 3014
  readonly defaultData = { audioAction: 'play', ambientTrack: '' }
  readonly exposable: readonly ExposableFieldSpec[] = [{ key: 'ambientTrack', label: 'Audio Track', kind: 'audio' }]
}

registerBoardNode(new AudioCueNode(), BUILTIN_BOARD_NODE_OWNER)
