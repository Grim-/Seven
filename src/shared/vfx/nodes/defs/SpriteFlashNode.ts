import { registerVfxNode } from '../../../extensions/vfx/nodes'
import { ColorInPort, CurveInPort, GradientInPort, SpriteInPort, Vec2InPort } from '../../ports'
import { floatField, type ChoiceField, type ConfigField } from '../../graph/fields'
import { blendChoice, durationField, enabledField, LAYER_NAME, offsetField, PLAY_MODE_CHOICE, VfxLayerNode } from '../layerNode'

/** Single animated sprite flash/billboard (slashes, hit sparks, rune stamps, impact stars). */
export class SpriteFlashNode extends VfxLayerNode {
  readonly id = 'sprite_flash'
  readonly label = 'Sprite Flash'
  readonly icon = 'Star'
  readonly tone = 'accent' as const
  readonly order = 18
  readonly description = 'Single animated sprite flash with scale/alpha curves and rotation (slashes, hit sparks, runes)'
  readonly fields: readonly ConfigField[] = [
    { input: new SpriteInPort('sprite', 'Sprite', 'starburst', { hint: 'Sprite, imported image, or Sprite Studio atlas slice' }), keys: ['sprite', 'customAssetId', 'customTileCrop'], spread: true },
    { input: new Vec2InPort('params:size', 'Size', [96, 96], { partLabels: ['W', 'H'], span: { min: 4, max: 1024, step: 2 } }), keys: ['size'], group: 'params' },
    { input: new ColorInPort('color', 'Color', 'accent'), keys: ['color'] },
    { input: new GradientInPort('colorStops', 'Color over Life'), keys: ['colorStops'] },
    { input: new CurveInPort('sizeCurve', 'Scale over Life', { span: { min: 0, max: 3, step: 0.05 } }), keys: ['sizeCurve'] },
    { input: new CurveInPort('alphaCurve', 'Alpha over Life'), keys: ['alphaCurve'] },
    durationField(320),
    floatField('rotationDeg', 'Rotation (°)', 0, { min: -360, max: 360, step: 5 }, { group: 'params' }),
    floatField('spinDeg', 'Spin (°/s)', 0, { min: -1440, max: 1440, step: 10 }, { group: 'params' }),
    offsetField,
    enabledField
  ]

  get choices(): readonly ChoiceField[] {
    return [LAYER_NAME, PLAY_MODE_CHOICE, blendChoice('How the sprite blends with what is under it')]
  }
}

registerVfxNode(new SpriteFlashNode(), 'builtin')
