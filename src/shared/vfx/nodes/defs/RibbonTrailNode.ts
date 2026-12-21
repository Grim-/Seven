import { registerVfxNode } from '../../../extensions/vfx/nodes'
import { floatField, valueField, type ChoiceField, type ConfigField } from '../../graph/fields'
import { blendChoice, durationField, enabledField, LAYER_NAME, offsetField, PLAY_MODE_CHOICE, VfxLayerNode } from '../layerNode'

/** A tapered trail following the effect's path. */
export class RibbonTrailNode extends VfxLayerNode {
  readonly id = 'ribbon_trail'
  readonly label = 'Ribbon Trail'
  readonly icon = 'Wind'
  readonly tone = 'cyan' as const
  readonly description = 'Tapered motion trail following projectile or anchor path'
  readonly order = 20
  readonly fields: readonly ConfigField[] = [
    enabledField,
    offsetField,
    floatField('ribbonWidth', 'Width', 16, { min: 1, max: 80, step: 1 }),
    floatField('ribbonLength', 'Length', 14, { min: 2, max: 60, step: 1 }),
    valueField('ribbonColor', 'Color', 'vfxColor', { kind: 'vfxColor', color: 'accent' }),
    durationField(0)
  ]

  get choices(): readonly ChoiceField[] {
    return [LAYER_NAME, PLAY_MODE_CHOICE, blendChoice('How the trail mixes with what is under it')]
  }
}

registerVfxNode(new RibbonTrailNode(), 'builtin')
