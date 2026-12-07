import type { VfxPrefab } from '../types'

export const SLASH_ARC_PREFAB: VfxPrefab = {
  id: 'slash_arc',
  name: 'Steel Slash',
  category: 'combat',
  space: 'world',
  looping: false,
  durationMs: 520,
  builtin: true,
  updatedAt: 0,
  layers: [
    {
      id: 'slash_sparks',
      name: 'Impact Sparks',
      kind: 'particle_emitter',
      simulationSpace: 'world',
      blendMode: 'add',
      sprite: 'hard_spark',
      ratePerSec: 0,
      bursts: [{ timeMs: 0, count: 26 }],
      maxParticles: 40,
      lifeMinMs: 220,
      lifeMaxMs: 500,
      sizeMin: 5,
      sizeMax: 13,
      speedMin: 150,
      speedMax: 420,
      angleMinDeg: -60,
      angleMaxDeg: 60,
      color: 'alert',
      colorStops: [
        { t: 0, color: 'ink', alpha: 1 },
        { t: 0.4, color: 'accent', alpha: 0.95 },
        { t: 1, color: 'alert', alpha: 0 }
      ],
      shape: { kind: 'line', width: 52 },
      behaviors: [
        { kind: 'drag', params: { drag: 0.9 } },
        { kind: 'gravity', params: { gx: 0, gy: 240 } },
        { kind: 'align_velocity', params: {} }
      ]
    },
    {
      id: 'slash_ring',
      name: 'Strike Flash',
      kind: 'particle_emitter',
      simulationSpace: 'world',
      blendMode: 'add',
      sprite: 'ring',
      ratePerSec: 0,
      bursts: [{ timeMs: 0, count: 1 }],
      maxParticles: 2,
      lifeMinMs: 220,
      lifeMaxMs: 220,
      sizeMin: 22,
      sizeMax: 22,
      speedMin: 0,
      speedMax: 0,
      color: 'ink',
      colorStops: [
        { t: 0, color: 'ink', alpha: 0.95 },
        { t: 1, color: 'alert', alpha: 0 }
      ],
      sizeCurve: [
        { t: 0, value: 0.4 },
        { t: 1, value: 2.6 }
      ],
      shape: { kind: 'point' }
    },
    {
      id: 'slash_shake',
      name: 'Hit Shake',
      kind: 'screen_fx',
      durationMs: 220,
      screenImpactId: 'shake_light',
      screenIntensity: 0.55
    }
  ]
}
