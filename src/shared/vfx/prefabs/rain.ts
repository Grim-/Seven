import type { VfxPrefab } from '../types'

export const RAIN_PREFAB: VfxPrefab = {
  id: 'weather_rain',
  name: 'Steady Rain',
  category: 'weather',
  space: 'screen',
  looping: true,
  durationMs: 0,
  warmupMs: 1800,
  builtin: true,
  updatedAt: 0,
  layers: [
    {
      id: 'rain_streaks',
      name: 'Rain Streaks',
      kind: 'particle_emitter',
      simulationSpace: 'world',
      blendMode: 'screen',
      sprite: 'rain_streak',
      ratePerSec: 110,
      maxParticles: 240,
      lifeMinMs: 700,
      lifeMaxMs: 1200,
      sizeMin: 12,
      sizeMax: 24,
      speedMin: 620,
      speedMax: 920,
      angleMinDeg: 100,
      angleMaxDeg: 108,
      color: 'cyan',
      colorStops: [
        { t: 0, color: 'ink', alpha: 0.45 },
        { t: 0.5, color: 'cyan', alpha: 0.55 },
        { t: 1, color: 'cyan', alpha: 0 }
      ],
      shape: { kind: 'screen_edge', edge: 'top' },
      behaviors: [{ kind: 'align_velocity', params: {} }]
    }
  ]
}
