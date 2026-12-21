import { registerVfxNode } from '../../../extensions/vfx/nodes'
import { floatField, type ChoiceField, type ConfigField } from '../../graph/fields'
import { enabledField, LAYER_NAME, VfxLayerNode } from '../layerNode'

const TRACK: ChoiceField = {
  field: { kind: 'entity', id: 'sfx:trackId', label: 'Sound', entityKind: 'audio', hint: 'The sound effect it plays' },
  key: 'trackId',
  group: 'sfx'
}

/** A sound effect in time with the effect. */
export class AudioCueNode extends VfxLayerNode {
  readonly id = 'audio_cue'
  readonly label = 'Audio Cue'
  readonly icon = 'Volume2'
  readonly tone = 'default' as const
  readonly description = 'Triggers a sound effect synchronized with the VFX timeline'
  readonly order = 40
  readonly fields: readonly ConfigField[] = [
    enabledField,
    floatField('volume', 'Volume', 1, { min: 0, max: 1, step: 0.01 }, { group: 'sfx' }),
    floatField('delayMs', 'Sound Delay (ms)', 0, { min: 0, max: 3000, step: 10 }, { group: 'sfx' })
  ]

  get choices(): readonly ChoiceField[] {
    return [LAYER_NAME, TRACK]
  }
}

registerVfxNode(new AudioCueNode(), 'builtin')
