import type { VfxPrefab } from '../types'

export const FIREBALL_EXPLOSION_PREFAB: VfxPrefab = {
  id: 'fireball_explosion',
  name: 'Fireball Explosion',
  category: 'spell',
  space: 'world',
  looping: false,
  durationMs: 950,
  builtin: true,
  updatedAt: 0,
  layers: [
    {
      id: 'blast_ring',
      name: 'Shockwave Ring',
      kind: 'particle_emitter',
      simulationSpace: 'world',
      blendMode: 'add',
      sprite: 'ring',
      ratePerSec: 0,
      bursts: [{ timeMs: 0, count: 1 }],
      maxParticles: 4,
      lifeMinMs: 360,
      lifeMaxMs: 360,
      sizeMin: 36,
      sizeMax: 36,
      speedMin: 0,
      speedMax: 0,
      color: 'amber',
      colorStops: [
        { t: 0, color: 'ink', alpha: 0.95 },
        { t: 0.5, color: 'amber', alpha: 0.65 },
        { t: 1, color: 'alert', alpha: 0 }
      ],
      sizeCurve: [
        { t: 0, value: 0.5 },
        { t: 1, value: 4.5 }
      ],
      shape: { kind: 'point' }
    },
    {
      id: 'blast_fire',
      name: 'Fire Burst',
      kind: 'particle_emitter',
      simulationSpace: 'world',
      blendMode: 'add',
      sprite: 'soft_orb',
      ratePerSec: 0,
      bursts: [{ timeMs: 0, count: 38 }],
      maxParticles: 60,
      lifeMinMs: 340,
      lifeMaxMs: 760,
      sizeMin: 14,
      sizeMax: 34,
      speedMin: 80,
      speedMax: 280,
      angleMinDeg: 0,
      angleMaxDeg: 360,
      color: 'amber',
      colorStops: [
        { t: 0, color: 'ink', alpha: 1 },
        { t: 0.3, color: 'amber', alpha: 0.92 },
        { t: 0.75, color: 'alert', alpha: 0.6 },
        { t: 1, color: 'alert', alpha: 0 }
      ],
      sizeCurve: [
        { t: 0, value: 0.5 },
        { t: 0.25, value: 1.2 },
        { t: 1, value: 0.2 }
      ],
      shape: { kind: 'circle_ring', radius: 12 },
      behaviors: [
        { kind: 'drag', params: { drag: 0.9 } },
        { kind: 'gravity', params: { gx: 0, gy: -90 } }
      ]
    },
    {
      id: 'blast_sparks',
      name: 'Flying Cinders',
      kind: 'particle_emitter',
      simulationSpace: 'world',
      blendMode: 'add',
      sprite: 'hard_spark',
      ratePerSec: 0,
      bursts: [{ timeMs: 0, count: 32 }],
      maxParticles: 50,
      lifeMinMs: 420,
      lifeMaxMs: 920,
      sizeMin: 4,
      sizeMax: 10,
      speedMin: 160,
      speedMax: 420,
      angleMinDeg: 0,
      angleMaxDeg: 360,
      color: 'accent',
      colorStops: [
        { t: 0, color: 'ink', alpha: 1 },
        { t: 0.5, color: 'amber', alpha: 0.9 },
        { t: 1, color: 'alert', alpha: 0 }
      ],
      shape: { kind: 'point' },
      behaviors: [
        { kind: 'drag', params: { drag: 0.93 } },
        { kind: 'gravity', params: { gx: 0, gy: 240 } },
        { kind: 'align_velocity', params: {} }
      ]
    },
    {
      id: 'blast_smoke',
      name: 'Lingering Smoke',
      kind: 'particle_emitter',
      simulationSpace: 'world',
      blendMode: 'normal',
      sprite: 'smoke_puff',
      ratePerSec: 0,
      bursts: [{ timeMs: 60, count: 14 }],
      maxParticles: 24,
      lifeMinMs: 650,
      lifeMaxMs: 1200,
      sizeMin: 28,
      sizeMax: 60,
      speedMin: 24,
      speedMax: 95,
      angleMinDeg: 0,
      angleMaxDeg: 360,
      color: 'dim',
      colorStops: [
        { t: 0, color: 'dim', alpha: 0.35 },
        { t: 0.5, color: 'dim', alpha: 0.25 },
        { t: 1, color: 'bg', alpha: 0 }
      ],
      sizeCurve: [
        { t: 0, value: 0.6 },
        { t: 1, value: 1.8 }
      ],
      shape: { kind: 'circle_ring', radius: 18 },
      behaviors: [
        { kind: 'drag', params: { drag: 0.93 } },
        { kind: 'gravity', params: { gx: 0, gy: -45 } },
        { kind: 'spin', params: { speedDeg: 40 } }
      ]
    },
    {
      id: 'blast_light',
      name: 'Flash Glow',
      kind: 'light_glow',
      durationMs: 360,
      blendMode: 'add',
      lightRadius: 210,
      lightIntensity: 1.1,
      lightColor: 'amber'
    },
    {
      id: 'blast_shake',
      name: 'Impact Shake',
      kind: 'screen_fx',
      startDelayMs: 0,
      durationMs: 340,
      screenImpactId: 'shake_heavy',
      screenIntensity: 0.72
    }
  ]
}
