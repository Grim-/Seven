import type { ExtensionParamField } from '../../../extensions/paramSchema'
import { registerVfxNode } from '../../../extensions/vfx/nodes'
import { fieldsOfParams, valueField, type ChoiceField, type ConfigField } from '../../graph/fields'
import { durationField, enabledField, LAYER_NAME, offsetField, PLAY_MODE_CHOICE, VfxLayerNode } from '../layerNode'

/** The ring's own settings, kept in the layer's `params`. */
export const SHOCKWAVE_PARAMS: readonly ExtensionParamField[] = [
  { kind: 'number', id: 'startRadius', label: 'Start Radius', min: 2, max: 120, step: 2, unit: 'px', default: 8, group: 'Ring' },
  { kind: 'number', id: 'endRadius', label: 'End Radius', min: 24, max: 520, step: 8, unit: 'px', default: 140, group: 'Ring' },
  { kind: 'number', id: 'thickness', label: 'Line Thickness', min: 1, max: 32, step: 1, unit: 'px', default: 6, group: 'Ring' },
  { kind: 'number', id: 'rings', label: 'Wave Count', min: 1, max: 4, step: 1, default: 2, group: 'Timing' },
  { kind: 'number', id: 'staggerMs', label: 'Wave Stagger', min: 0, max: 400, step: 20, unit: 'ms', default: 120, group: 'Timing' },
  { kind: 'number', id: 'ringDurationMs', label: 'Wave Duration', min: 120, max: 2000, step: 40, unit: 'ms', default: 650, group: 'Timing' }
]

const RING = fieldsOfParams(SHOCKWAVE_PARAMS, 'params:', 'params')

/** Expanding rings with no particles. */
export class ShockwaveRingNode extends VfxLayerNode {
  readonly id = 'shockwave_ring'
  readonly label = 'Shockwave Ring'
  readonly icon = 'CircleDot'
  readonly tone = 'cyan' as const
  readonly description = 'Animated expanding procedural shockwave / ripple rings with zero particle overhead.'
  readonly order = 35
  readonly fields: readonly ConfigField[] = [
    enabledField,
    offsetField,
    ...RING.fields,
    valueField('color', 'Color', 'vfxColor', { kind: 'vfxColor', color: 'accent' }),
    durationField(650)
  ]

  get choices(): readonly ChoiceField[] {
    return [LAYER_NAME, PLAY_MODE_CHOICE, ...RING.choices]
  }
}

registerVfxNode(new ShockwaveRingNode(), 'builtin')
