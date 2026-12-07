import type { VfxPrefab } from '../types'

export const PETALS_PREFAB: VfxPrefab = {
  id: 'weather_petals',
  name: 'Drifting Petals',
  category: 'weather',
  space: 'screen',
  looping: true,
  durationMs: 0,
  warmupMs: 3000,
  builtin: true,
  updatedAt: 0,
  layers: [
    {
      id: 'blossom_petals',
      name: 'Blossom Petals',
      kind: 'particle_emitter',
      simulationSpace: 'world',
      blendMode: 'normal',
      sprite: 'petal',
      ratePerSec: 22,
      maxParticles: 120,
      lifeMinMs: 4200,
      lifeMaxMs: 7000,
      sizeMin: 8,
      sizeMax: 16,
      speedMin: 36,
      speedMax: 78,
      angleMinDeg: 30,
      angleMaxDeg: 75,
      color: 'accent',
      colorStops: [
        { t: 0, color: 'accent-soft', alpha: 0 },
        { t: 0.2, color: 'accent', alpha: 0.85 },
        { t: 0.85, color: 'accent-soft', alpha: 0.7 },
        { t: 1, color: 'accent-soft', alpha: 0 }
      ],
      shape: { kind: 'screen_edge', edge: 'top' },
      behaviors: [
        { kind: 'wind_sway', params: { amplitude: 52, frequency: 1.5 } },
        { kind: 'spin', params: { speedDeg: 75 } }
      ]
    },
    {
      id: 'golden_motes',
      name: 'Sunlit Motes',
      kind: 'particle_emitter',
      simulationSpace: 'world',
      blendMode: 'add',
      sprite: 'soft_orb',
      ratePerSec: 12,
      maxParticles: 60,
      lifeMinMs: 2800,
      lifeMaxMs: 5200,
      sizeMin: 4,
      sizeMax: 9,
      speedMin: 12,
      speedMax: 30,
      angleMinDeg: -120,
      angleMaxDeg: -60,
      color: 'amber',
      colorStops: [
        { t: 0, color: 'amber', alpha: 0 },
        { t: 0.5, color: 'amber', alpha: 0.55 },
        { t: 1, color: 'amber', alpha: 0 }
      ],
      shape: { kind: 'viewport_fill' },
      behaviors: [{ kind: 'wind_sway', params: { amplitude: 20, frequency: 1.1 } }]
    }
  ]
}
