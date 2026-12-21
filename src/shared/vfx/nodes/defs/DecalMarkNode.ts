import { registerVfxNode } from '../../../extensions/vfx/nodes'
import { ColorInPort, FloatInPort, SpriteInPort, Vec2InPort } from '../../ports'
import { floatField, type ChoiceField, type ConfigField } from '../../graph/fields'
import { blendChoice, enabledField, LAYER_NAME, offsetField, PLAY_MODE_CHOICE, VfxLayerNode } from '../layerNode'

/** Persistent/fading ground decal or rune mark (scorch marks, frost patches, sigils). */
export class DecalMarkNode extends VfxLayerNode {
  readonly id = 'decal_mark'
  readonly label = 'Ground Decal'
  readonly icon = 'Stamp'
  readonly tone = 'ok' as const
  readonly order = 38
  readonly description = 'Anchored ground mark or sigil with fade-in, hold, and fade-out timing'
  readonly fields: readonly ConfigField[] = [
    { input: new SpriteInPort('sprite', 'Sprite', 'halo_ring', { hint: 'Decal sprite, imported image, or Sprite Studio atlas slice' }), keys: ['sprite', 'customAssetId', 'customTileCrop'], spread: true },
    { input: new Vec2InPort('params:size', 'Size', [120, 120], { partLabels: ['W', 'H'], span: { min: 8, max: 1024, step: 4 } }), keys: ['size'], group: 'params' },
    { input: new ColorInPort('color', 'Color', 'accent'), keys: ['color'] },
    { input: new FloatInPort('params:opacity', 'Opacity', 0.85, { span: { min: 0.05, max: 1, step: 0.05 } }), keys: ['opacity'], group: 'params' },
    floatField('fadeInMs', 'Fade In (ms)', 120, { min: 0, max: 3000, step: 20 }, { group: 'params' }),
    floatField('holdMs', 'Hold (ms)', 1200, { min: 0, max: 30000, step: 50 }, { group: 'params' }),
    floatField('fadeOutMs', 'Fade Out (ms)', 600, { min: 0, max: 10000, step: 50 }, { group: 'params' }),
    floatField('rotationDeg', 'Rotation (°)', 0, { min: -360, max: 360, step: 5 }, { group: 'params' }),
    offsetField,
    enabledField
  ]

  get choices(): readonly ChoiceField[] {
    return [LAYER_NAME, PLAY_MODE_CHOICE, blendChoice('How the decal blends onto the ground')]
  }
}

registerVfxNode(new DecalMarkNode(), 'builtin')
