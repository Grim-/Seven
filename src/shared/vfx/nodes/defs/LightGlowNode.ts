import { registerVfxNode } from '../../../extensions/vfx/nodes'
import { floatField, valueField, type ChoiceField, type ConfigField } from '../../graph/fields'
import { blendChoice, durationField, enabledField, LAYER_NAME, offsetField, PLAY_MODE_CHOICE, VfxLayerNode } from '../layerNode'

/** A flickering radial glow around the effect. */
export class LightGlowNode extends VfxLayerNode {
  readonly id = 'light_glow'
  readonly label = 'Light Glow'
  readonly icon = 'Sun'
  readonly tone = 'ok' as const
  readonly description = 'Additive flickering radial halo around the emitter origin'
  readonly order = 30
  readonly fields: readonly ConfigField[] = [
    enabledField,
    offsetField,
    floatField('lightRadius', 'Radius', 110, { min: 0, max: 600, step: 1 }),
    floatField('lightIntensity', 'Intensity', 0.65, { min: 0, max: 2, step: 0.01 }),
    floatField('lightFlicker', 'Flicker', 0, { min: 0, max: 1, step: 0.01 }),
    valueField('lightColor', 'Color', 'vfxColor', { kind: 'vfxColor', color: 'accent' }),
    durationField(0)
  ]

  get choices(): readonly ChoiceField[] {
    return [LAYER_NAME, PLAY_MODE_CHOICE, blendChoice('Unset: Add')]
  }
}

registerVfxNode(new LightGlowNode(), 'builtin')
