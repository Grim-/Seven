import type { VfxNodeIO } from '../../extensions/vfx/nodes'
import type { GraphNodeResult, MapInputSpec, MapOutputSpec } from '../../graphTypes'
import type { VfxLayerDef, VfxPrefab } from '../types'
import { EventInPort, EventOutPort, MotionInPort } from '../ports'
import { boolField, floatField, vec2Field, type ChoiceField } from '../graph/fields'
import { VfxConfigNode } from './configNode'

type Config = Record<string, unknown>

/** Standard Start event input for layers and sub-emitters. */
export const START_INPUT: MapInputSpec = new EventInPort('start', 'Start', {
  hint: 'Event that starts this layer'
})

/** Standard Stop event input for layers. */
export const STOP_INPUT: MapInputSpec = new EventInPort('stop', 'Stop', {
  hint: 'Event that stops emitting (active particles drain naturally)'
})

/** Optional Motion driver input for layers. */
export const MOTION_INPUT: MapInputSpec = new MotionInPort('motion', 'Motion', {
  section: 'Settings',
  hint: 'Optional motion path driving this layer'
})

export const LAYER_NAME: ChoiceField = { field: { kind: 'text', id: 'name', label: 'Name', default: '' }, key: 'name' }

export const PLAY_MODE_CHOICE: ChoiceField = {
  field: {
    kind: 'choice',
    id: 'playMode',
    label: 'Play Mode',
    options: [
      { value: 'one_shot', label: 'One-Shot', hint: 'Runs for Duration / Bursts, drains, then fires On End' },
      { value: 'looping', label: 'Looping', hint: 'Runs continuously until Stop is triggered' }
    ],
    default: 'one_shot'
  },
  key: 'playMode'
}

const BLEND_OPTIONS = [
  { value: '', label: 'Default' },
  { value: 'normal', label: 'Normal' },
  { value: 'add', label: 'Add' },
  { value: 'screen', label: 'Screen' },
  { value: 'multiply', label: 'Multiply' }
] as const

export const blendChoice = (hint: string): ChoiceField => ({
  field: { kind: 'choice', id: 'blendMode', label: 'Blend', options: BLEND_OPTIONS, default: '', hint },
  key: 'blendMode'
})

export const enabledField = boolField('enabled', 'Enabled', true)
export const offsetField = vec2Field('offset', 'Offset', [0, 0], { min: -500, max: 500, step: 2 }, { hint: 'Position offset (px) from trigger origin' })
export const durationField = (shown: number) => floatField('durationMs', 'Duration (ms)', shown, { min: 0, max: 6000, step: 10 })

/**
 * A layer of a VFX effect, one node class per layer kind (its id is the layer kind).
 * Accepts `Start` and `Stop` events; fires `On Start` and `On End` events.
 */
export abstract class VfxLayerNode extends VfxConfigNode {
  readonly group: string = 'Layers & Visuals'
  readonly ownInputs: readonly MapInputSpec[] = [START_INPUT, STOP_INPUT, MOTION_INPUT]
  readonly outputs: readonly MapOutputSpec[] = [
    new EventOutPort('onStart', 'On Start', 'Fires when this layer begins'),
    new EventOutPort('onEnd', 'On End', 'Fires once this layer finishes and drains')
  ]

  configOf(io: VfxNodeIO): Config {
    const config: Config = { id: io.nodeId, kind: this.id, ...super.configOf(io) }
    const motion = io.input('motion')
    if (motion?.kind === 'vfxMotion') {
      config.motion = { kind: motion.motion.kind, ...motion.motion.params }
    }
    return config
  }

  outputsOf(io: VfxNodeIO): GraphNodeResult {
    return {
      onStart: { kind: 'trigger', trigger: { event: 'onStart', layerId: io.nodeId } },
      onEnd: { kind: 'trigger', trigger: { event: 'onEnd', layerId: io.nodeId } }
    }
  }

  addTo(prefab: VfxPrefab, config: Readonly<Config>): void {
    prefab.layers.push(config as unknown as VfxLayerDef)
  }
}
