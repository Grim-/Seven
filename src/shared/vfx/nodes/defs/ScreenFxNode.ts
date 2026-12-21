import { registerVfxNode } from '../../../extensions/vfx/nodes'
import { floatField, vec2Field, type ChoiceField, type ConfigField } from '../../graph/fields'
import { durationField, enabledField, LAYER_NAME, PLAY_MODE_CHOICE, VfxLayerNode } from '../layerNode'

/** The rich control (`paramControlRegistry`) the Impact setting uses: the renderer's screen impacts. */
export const VFX_SCREEN_IMPACT_CONTROL = 'vfx.screenImpact'

const IMPACT: ChoiceField = {
  field: {
    kind: 'text',
    id: 'screenImpactId',
    label: 'Impact',
    default: '',
    placeholder: 'shake_light',
    control: { id: VFX_SCREEN_IMPACT_CONTROL },
    hint: 'The screen impact it plays (a shake, a flash…)'
  },
  key: 'screenImpactId'
}

/** A camera shake, screen flash or other screen impact. */
export class ScreenFxNode extends VfxLayerNode {
  readonly id = 'screen_fx'
  readonly label = 'Screen Impact'
  readonly icon = 'Zap'
  readonly tone = 'alert' as const
  readonly description = 'Triggers a camera shake, screen flash, or chromatic impact'
  readonly order = 50
  readonly fields: readonly ConfigField[] = [
    enabledField,
    floatField('screenIntensity', 'Intensity', 0.7, { min: 0, max: 2, step: 0.01 }),
    vec2Field('direction', 'Direction', [0, 0], { min: -1, max: 1, step: 0.1 }, { group: 'params', hint: 'Optional directional punch bias [X, Y]' }),
    durationField(360)
  ]

  get choices(): readonly ChoiceField[] {
    return [LAYER_NAME, PLAY_MODE_CHOICE, IMPACT]
  }
}

registerVfxNode(new ScreenFxNode(), 'builtin')
