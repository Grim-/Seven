import type { VfxPrefab } from '../types'

export const TORCH_FLAME_PREFAB: VfxPrefab = {
  id: 'torch_flame',
  name: 'Torch / Campfire Flame',
  category: 'prop',
  space: 'world',
  looping: true,
  durationMs: 0,
  warmupMs: 1200,
  builtin: true,
  updatedAt: 0,
  layers: [
    {
      id: 'torch_fire',
      name: 'Flame Tongues',
      kind: 'particle_emitter',
      simulationSpace: 'world',
      blendMode: 'add',
      sprite: 'soft_orb',
      ratePerSec: 42,
      maxParticles: 65,
      lifeMinMs: 280,
      lifeMaxMs: 560,
      sizeMin: 10,
      sizeMax: 24,
      speedMin: 36,
      speedMax: 92,
      angleMinDeg: -108,
      angleMaxDeg: -72,
      color: 'amber',
      colorStops: [
        { t: 0, color: 'ink', alpha: 0.95 },
        { t: 0.35, color: 'amber', alpha: 0.85 },
        { t: 0.8, color: 'alert', alpha: 0.5 },
        { t: 1, color: 'alert', alpha: 0 }
      ],
      sizeCurve: [
        { t: 0, value: 0.65 },
        { t: 0.3, value: 1 },
        { t: 1, value: 0.15 }
      ],
      shape: { kind: 'circle_ring', radius: 6 },
      behaviors: [{ kind: 'wind_sway', params: { amplitude: 18, frequency: 4 } }]
    },
    {
      id: 'torch_sparks',
      name: 'Rising Cinders',
      kind: 'particle_emitter',
      simulationSpace: 'world',
      blendMode: 'add',
      sprite: 'hard_spark',
      ratePerSec: 12,
      maxParticles: 32,
      lifeMinMs: 550,
      lifeMaxMs: 1200,
      sizeMin: 3,
      sizeMax: 7,
      speedMin: 45,
      speedMax: 110,
      angleMinDeg: -120,
      angleMaxDeg: -60,
      color: 'amber',
      colorStops: [
        { t: 0, color: 'amber', alpha: 1 },
        { t: 1, color: 'alert', alpha: 0 }
      ],
      shape: { kind: 'circle_ring', radius: 10 },
      behaviors: [{ kind: 'wind_sway', params: { amplitude: 32, frequency: 2.5 } }]
    },
    {
      id: 'torch_light',
      name: 'Flickering Warmth',
      kind: 'light_glow',
      blendMode: 'add',
      lightRadius: 145,
      lightIntensity: 0.62,
      lightFlicker: 0.24,
      lightColor: 'amber'
    }
  ]
}
