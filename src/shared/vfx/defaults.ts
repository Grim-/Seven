import type { VfxCategory, VfxLayerDef, VfxPrefab, VfxSpace } from './types'

const uid = (prefix: string) => `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`

/** Sane default particle emitter layer — looks luminous and natural immediately on creation. */
export function createDefaultEmitterLayer(name = 'Particles'): VfxLayerDef {
  return {
    id: uid('emit'),
    name,
    kind: 'particle_emitter',
    enabled: true,
    startDelayMs: 0,
    durationMs: 0,
    simulationSpace: 'world',
    blendMode: 'add',
    sprite: 'soft_orb',
    ratePerSec: 28,
    bursts: [{ timeMs: 0, count: 14 }],
    maxParticles: 160,
    lifeMinMs: 420,
    lifeMaxMs: 920,
    sizeMin: 8,
    sizeMax: 20,
    speedMin: 40,
    speedMax: 150,
    angleMinDeg: 0,
    angleMaxDeg: 360,
    color: 'accent',
    colorStops: [
      { t: 0, color: 'ink', alpha: 0.95 },
      { t: 0.35, color: 'accent', alpha: 0.85 },
      { t: 1, color: 'alert', alpha: 0 }
    ],
    sizeCurve: [
      { t: 0, value: 0.45 },
      { t: 0.25, value: 1 },
      { t: 1, value: 0.15 }
    ],
    alphaCurve: [
      { t: 0, value: 0 },
      { t: 0.15, value: 1 },
      { t: 1, value: 0 }
    ],
    shape: { kind: 'circle_ring', radius: 14 },
    behaviors: [
      { kind: 'drag', params: { drag: 0.94 } },
      { kind: 'gravity', params: { gx: 0, gy: -45 } }
    ]
  }
}

export function createDefaultRibbonLayer(name = 'Motion Trail'): VfxLayerDef {
  return {
    id: uid('rib'),
    name,
    kind: 'ribbon_trail',
    enabled: true,
    startDelayMs: 0,
    durationMs: 0,
    blendMode: 'add',
    ribbonWidth: 16,
    ribbonLength: 14,
    ribbonColor: 'accent'
  }
}

export function createDefaultLightLayer(name = 'Point Glow'): VfxLayerDef {
  return {
    id: uid('lit'),
    name,
    kind: 'light_glow',
    enabled: true,
    startDelayMs: 0,
    durationMs: 0,
    blendMode: 'add',
    lightRadius: 110,
    lightIntensity: 0.65,
    lightFlicker: 0.12,
    lightColor: 'accent'
  }
}

export function createDefaultAudioLayer(name = 'Sound Cue'): VfxLayerDef {
  return {
    id: uid('sfx'),
    name,
    kind: 'audio_cue',
    enabled: true,
    startDelayMs: 0,
    durationMs: 0
  }
}

export function createDefaultScreenFxLayer(name = 'Camera Impact'): VfxLayerDef {
  return {
    id: uid('scr'),
    name,
    kind: 'screen_fx',
    enabled: true,
    startDelayMs: 0,
    durationMs: 420,
    screenImpactId: 'shake_light',
    screenIntensity: 0.65
  }
}

export function createDefaultVfxPrefab(opts: {
  name?: string
  category?: VfxCategory
  space?: VfxSpace
  looping?: boolean
} = {}): VfxPrefab {
  const name = opts.name?.trim() || 'New Effect'
  const looping = opts.looping ?? false
  return {
    id: `vfx_${Date.now().toString(36)}`,
    name,
    category: opts.category ?? 'spell',
    space: opts.space ?? 'world',
    looping,
    durationMs: looping ? 0 : 1200,
    layers: [createDefaultEmitterLayer('Core Sparks'), createDefaultLightLayer('Core Glow')],
    updatedAt: Date.now()
  }
}
