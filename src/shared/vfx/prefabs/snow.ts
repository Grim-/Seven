import type { VfxPrefab } from '../types'

export const SNOW_PREFAB: VfxPrefab = {
  id: 'weather_snow',
  name: 'Falling Snow',
  category: 'weather',
  space: 'screen',
  looping: true,
  durationMs: 0,
  warmupMs: 3200,
  builtin: true,
  updatedAt: 0,
  layers: [
    {
      id: 'snow_flakes',
      name: 'Snowflakes',
      kind: 'particle_emitter',
      simulationSpace: 'world',
      blendMode: 'screen',
      sprite: 'soft_orb',
      ratePerSec: 42,
      maxParticles: 220,
      lifeMinMs: 4000,
      lifeMaxMs: 7200,
      sizeMin: 4,
      sizeMax: 12,
      speedMin: 34,
      speedMax: 84,
      angleMinDeg: 80,
      angleMaxDeg: 105,
      color: 'ink',
      colorStops: [
        { t: 0, color: 'ink', alpha: 0 },
        { t: 0.15, color: 'ink', alpha: 0.72 },
        { t: 0.85, color: 'cyan', alpha: 0.55 },
        { t: 1, color: 'cyan', alpha: 0 }
      ],
      shape: { kind: 'screen_edge', edge: 'top' },
      behaviors: [{ kind: 'wind_sway', params: { amplitude: 32, frequency: 1.4 } }]
    }
  ]
}
