import type { VfxPrefab } from '../types'

export const ASH_PREFAB: VfxPrefab = {
  id: 'weather_ash',
  name: 'Ember & Ash',
  category: 'weather',
  space: 'screen',
  looping: true,
  durationMs: 0,
  warmupMs: 2600,
  builtin: true,
  updatedAt: 0,
  layers: [
    {
      id: 'rising_embers',
      name: 'Glowing Cinders',
      kind: 'particle_emitter',
      simulationSpace: 'world',
      blendMode: 'add',
      sprite: 'soft_orb',
      ratePerSec: 26,
      maxParticles: 120,
      lifeMinMs: 2600,
      lifeMaxMs: 4800,
      sizeMin: 3,
      sizeMax: 9,
      speedMin: 55,
      speedMax: 135,
      angleMinDeg: -115,
      angleMaxDeg: -65,
      color: 'amber',
      colorStops: [
        { t: 0, color: 'amber', alpha: 0 },
        { t: 0.15, color: 'amber', alpha: 0.95 },
        { t: 0.65, color: 'amber', alpha: 0.85 },
        { t: 0.88, color: 'accent', alpha: 0.55 },
        { t: 1, color: 'accent', alpha: 0 }
      ],
      shape: { kind: 'screen_edge', edge: 'bottom' },
      behaviors: [{ kind: 'wind_sway', params: { amplitude: 40, frequency: 1.9 } }]
    },
    {
      id: 'ash_flakes',
      name: 'Pale Ash',
      kind: 'particle_emitter',
      simulationSpace: 'world',
      blendMode: 'normal',
      sprite: 'petal',
      ratePerSec: 18,
      maxParticles: 90,
      lifeMinMs: 3600,
      lifeMaxMs: 6200,
      sizeMin: 5,
      sizeMax: 11,
      speedMin: 24,
      speedMax: 58,
      angleMinDeg: 65,
      angleMaxDeg: 115,
      color: 'dim',
      colorStops: [
        { t: 0, color: 'dim', alpha: 0 },
        { t: 0.25, color: 'dim', alpha: 0.5 },
        { t: 1, color: 'dim', alpha: 0 }
      ],
      shape: { kind: 'screen_edge', edge: 'top' },
      behaviors: [
        { kind: 'wind_sway', params: { amplitude: 48, frequency: 1.2 } },
        { kind: 'spin', params: { speedDeg: 45 } }
      ]
    }
  ]
}
