import { registerVfxNode, type VfxNodeIO } from '../../../extensions/vfx/nodes'
import type { MapInputSpec, MapOutputSpec } from '../../../graphTypes'
import { vfxSpawnShapeRegistry } from '../../shapes/registry'
import { BoolInPort, BurstsInPort, ColorInPort, CurveInPort, EventOutPort, FloatInPort, GradientInPort, RangeInPort, ShapeInPort, SpriteInPort, Vec2InPort } from '../../ports'
import { fieldsOfParams, floatField, vec2Field, type ChoiceField, type ConfigField } from '../../graph/fields'
import type { ConfigFields } from '../configNode'
import {
  blendChoice,
  durationField,
  enabledField,
  LAYER_NAME,
  MOTION_INPUT,
  offsetField,
  PLAY_MODE_CHOICE,
  START_INPUT,
  STOP_INPUT,
  VfxLayerNode
} from '../layerNode'

type Config = Record<string, unknown>

const SHAPE_PREFIX = 'shape:'

const SPACE_CHOICE: ChoiceField = {
  field: {
    kind: 'choice',
    id: 'simulationSpace',
    label: 'Simulation',
    options: [
      { value: '', label: 'Default' },
      { value: 'world', label: 'World', hint: 'Particles stay where they were born' },
      { value: 'local', label: 'Local', hint: 'Particles move with the effect' }
    ],
    default: ''
  },
  key: 'simulationSpace'
}

/** Emits particles with first-class composable Vector2/Float physics ports (velocity, gravity, drag, wind, turbulence, spin, vortex, bounce). */
export class ParticleEmitterNode extends VfxLayerNode {
  readonly id = 'particle_emitter'
  readonly label = 'Particle System'
  readonly icon = 'Sparkles'
  readonly tone = 'accent' as const
  readonly description = 'GPU-pooled particle burst or stream with composable Vector2 velocity, gravity, drag, wind & turbulence ports'
  readonly order = 10
  readonly ownInputs: readonly MapInputSpec[] = [
    START_INPUT,
    STOP_INPUT,
    new ShapeInPort('shape', 'Spawn Shape', { section: 'Settings', hint: 'Optional Spawn Shape node (overrides inline Spawn Shape choice)' }),
    MOTION_INPUT
  ]
  readonly outputs: readonly MapOutputSpec[] = [
    new EventOutPort('onStart', 'On Start', 'Fires when this particle system begins'),
    new EventOutPort('onEnd', 'On End', 'Fires once all emitted particles have drained'),
    new EventOutPort('onParticleDeath', 'On Particle Death', 'Fires at the position where each particle expires')
  ]
  readonly fields: readonly ConfigField[] = [
    // Common everyday particle controls (shown immediately on the open Common tab)
    { input: new SpriteInPort('sprite', 'Sprite', 'soft_orb', { common: true, section: 'Look', hint: 'Particle sprite, imported image, or Sprite Studio atlas slice' }), keys: ['sprite', 'customAssetId', 'customTileCrop'], spread: true },
    { input: new ColorInPort('color', 'Color', 'accent', { common: true, section: 'Look' }), keys: ['color'] },
    { input: new RangeInPort('size', 'Size', [8, 18], { common: true, section: 'Look', span: { min: 0, max: 120, step: 1 } }), keys: ['sizeMin', 'sizeMax'] },
    { input: new FloatInPort('ratePerSec', 'Rate / s', 0, { common: true, section: 'Emission', span: { min: 0, max: 400, step: 1 } }), keys: ['ratePerSec'] },
    { input: new BurstsInPort('bursts', 'Bursts', { common: true, section: 'Emission' }), keys: ['bursts'] },
    // Look & over-life curves
    { input: new GradientInPort('colorStops', 'Color over Life', { section: 'Look' }), keys: ['colorStops'] },
    { input: new CurveInPort('sizeCurve', 'Size over Life', { section: 'Look', span: { min: 0, max: 2, step: 0.05 } }), keys: ['sizeCurve'] },
    { input: new CurveInPort('alphaCurve', 'Alpha over Life', { section: 'Look' }), keys: ['alphaCurve'] },
    // Emission & lifecycle
    { input: new RangeInPort('life', 'Life (ms)', [450, 950], { section: 'Emission', span: { min: 0, max: 4000, step: 10 } }), keys: ['lifeMinMs', 'lifeMaxMs'] },
    durationField(0),
    floatField('maxParticles', 'Max Particles', 240, { min: 1, max: 2000, step: 1 }),
    offsetField,
    enabledField,
    // Motion & core physics
    { input: new Vec2InPort('velocity', 'Velocity', [0, 0], { section: 'Motion', span: { min: -2000, max: 2000, step: 5 }, hint: 'Base directional velocity (px/s)' }), keys: ['velocity'] },
    { input: new Vec2InPort('velocityRandom', 'Velocity ±', [0, 0], { section: 'Motion', span: { min: 0, max: 2000, step: 5 }, hint: 'Random ± velocity spread per axis (px/s)' }), keys: ['velocityRandom'] },
    { input: new Vec2InPort('gravity', 'Gravity', [0, 0], { section: 'Motion', span: { min: -1200, max: 1200, step: 10 }, hint: 'Constant directional acceleration (px/s²)' }), keys: ['gravity'] },
    { input: new FloatInPort('drag', 'Drag', 0, { section: 'Motion', span: { min: 0, max: 0.99, step: 0.01 }, hint: 'Air damping (0 = none, 0.99 = heavy)' }), keys: ['drag'] },
    { input: new RangeInPort('speed', 'Radial Speed', [40, 140], { section: 'Motion', span: { min: 0, max: 2000, step: 5 } }), keys: ['speedMin', 'speedMax'] },
    { input: new RangeInPort('angle', 'Radial Angle (°)', [0, 360], { section: 'Motion', span: { min: 0, max: 360, step: 1 } }), keys: ['angleMinDeg', 'angleMaxDeg'] },
    // Secondary forces, vortex & bounce
    { input: new Vec2InPort('wind', 'Wind', [0, 0], { section: 'Forces', span: { min: -800, max: 800, step: 5 }, hint: 'Directional wind force with organic sway (px/s²)' }), keys: ['wind'] },
    { input: new Vec2InPort('turbulence', 'Turbulence', [0, 0], { section: 'Forces', span: { min: 0, max: 500, step: 5 }, hint: '2D chaotic swirl strength (px/s²)' }), keys: ['turbulence'] },
    { input: new FloatInPort('spinDeg', 'Spin (°/s)', 0, { section: 'Forces', span: { min: 0, max: 720, step: 10 }, hint: 'Particle spin speed in degrees/sec' }), keys: ['spinDeg'] },
    { input: new BoolInPort('alignToVelocity', 'Align Velocity', false, { section: 'Forces', hint: 'Rotate sprite along velocity vector' }), keys: ['alignToVelocity'] },
    vec2Field('vortex', 'Vortex [Pull, Swirl]', [0, 0], { min: -900, max: 900, step: 15 }, { section: 'Forces', partLabels: ['Pull', 'Swirl'], hint: 'Positive Pull = inward; negative = repel' }),
    { input: new FloatInPort('vortexRadius', 'Vortex Radius', 220, { section: 'Forces', span: { min: 20, max: 600, step: 10 } }), keys: ['vortexRadius'] },
    { input: new FloatInPort('vortexKillRadius', 'Vortex Absorb', 0, { section: 'Forces', span: { min: 0, max: 64, step: 2 } }), keys: ['vortexKillRadius'] },
    { input: new FloatInPort('bounceY', 'Bounce Floor Y', 0, { section: 'Forces', span: { min: -400, max: 400, step: 4 } }), keys: ['bounceY'] },
    { input: new FloatInPort('bounceRestitution', 'Bounciness', 0.55, { section: 'Forces', span: { min: 0, max: 1.1, step: 0.05 } }), keys: ['bounceRestitution'] }
  ]

  get choices(): readonly ChoiceField[] {
    const shapes = vfxSpawnShapeRegistry.list()
    const shape: ChoiceField = {
      field: {
        kind: 'choice',
        id: 'shapeKind',
        label: 'Spawn Shape',
        options: [{ value: '', label: 'Default' }, ...shapes.map((s) => ({ value: s.kind, label: s.label, ...(s.description ? { hint: s.description } : {}) }))],
        default: ''
      },
      key: 'kind',
      group: 'shape'
    }
    return [LAYER_NAME, PLAY_MODE_CHOICE, SPACE_CHOICE, blendChoice('How particles mix with what is under them'), shape]
  }

  /** The chosen spawn shape's settings, as ports. */
  fieldsFor(params: Record<string, unknown>): ConfigFields {
    const shape = typeof params.shapeKind === 'string' ? vfxSpawnShapeRegistry.get(params.shapeKind) : undefined
    return shape?.params?.length ? fieldsOfParams(shape.params, SHAPE_PREFIX, 'shape') : { fields: [], choices: [] }
  }

  configOf(io: VfxNodeIO): Config {
    const config = super.configOf(io)
    const wiredShape = io.input('shape')
    if (wiredShape?.kind === 'vfxShape') {
      config.shape = { kind: wiredShape.shape.kind, ...wiredShape.shape.params }
    }
    return config
  }

  outputsOf(io: VfxNodeIO) {
    return {
      ...super.outputsOf(io),
      onParticleDeath: { kind: 'trigger' as const, trigger: { event: 'onParticleDeath', layerId: io.nodeId } }
    }
  }
}

registerVfxNode(new ParticleEmitterNode(), 'builtin')
