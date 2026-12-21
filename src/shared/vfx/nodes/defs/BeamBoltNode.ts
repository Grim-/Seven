import { registerVfxNode } from '../../../extensions/vfx/nodes'
import { floatField, intField, valueField, vec2Field, type ChoiceField, type ConfigField } from '../../graph/fields'
import { blendChoice, durationField, enabledField, LAYER_NAME, offsetField, PLAY_MODE_CHOICE, VfxLayerNode } from '../layerNode'

/** Glowing point-to-point energy beam or jagged lightning bolt. */
export class BeamBoltNode extends VfxLayerNode {
  readonly id = 'beam_bolt'
  readonly label = 'Beam / Lightning'
  readonly icon = 'Zap'
  readonly tone = 'cyan' as const
  readonly order = 25
  readonly description = 'Point-to-point glowing energy beam or jagged lightning arc from origin to target/end offset'
  readonly fields: readonly ConfigField[] = [
    enabledField,
    offsetField,
    vec2Field('endOffset', 'End Offset', [220, 0], { min: -1200, max: 1200, step: 4 }, { group: 'params', hint: 'Fallback end point relative to origin when no Target is set' }),
    floatField('width', 'Width', 10, { min: 1, max: 120, step: 1 }, { group: 'params' }),
    intField('segments', 'Segments', 12, { min: 2, max: 48, step: 1 }, { group: 'params' }),
    floatField('jitter', 'Lightning Jitter', 18, { min: 0, max: 160, step: 1 }, { group: 'params' }),
    floatField('flickerHz', 'Flicker (Hz)', 18, { min: 0, max: 60, step: 1 }, { group: 'params' }),
    valueField('color', 'Glow Color', 'vfxColor', { kind: 'vfxColor', color: 'cyan' }),
    valueField('alphaCurve', 'Alpha over Life', 'curve'),
    durationField(380)
  ]

  get choices(): readonly ChoiceField[] {
    return [LAYER_NAME, PLAY_MODE_CHOICE, blendChoice('Unset: Add')]
  }
}

registerVfxNode(new BeamBoltNode(), 'builtin')
