import type { VfxPrefab } from '../types'

export const STORM_PREFAB: VfxPrefab = {
  id: 'weather_storm',
  name: 'Thunderstorm',
  category: 'weather',
  space: 'screen',
  looping: true,
  durationMs: 0,
  warmupMs: 2000,
  builtin: true,
  updatedAt: 0,
  layers: [
    {
      id: 'storm_rain',
      name: 'Driving Gale Rain',
      kind: 'particle_emitter',
      simulationSpace: 'world',
      blendMode: 'screen',
      sprite: 'rain_streak',
      ratePerSec: 180,
      maxParticles: 340,
      lifeMinMs: 550,
      lifeMaxMs: 950,
      sizeMin: 16,
      sizeMax: 30,
      speedMin: 820,
      speedMax: 1240,
      angleMinDeg: 108,
      angleMaxDeg: 118,
      color: 'cyan',
      colorStops: [
        { t: 0, color: 'ink', alpha: 0.55 },
        { t: 0.6, color: 'cyan', alpha: 0.65 },
        { t: 1, color: 'cyan', alpha: 0 }
      ],
      shape: { kind: 'screen_edge', edge: 'top' },
      behaviors: [{ kind: 'align_velocity', params: {} }]
    },
    {
      id: 'storm_mist',
      name: 'Gale Mist',
      kind: 'particle_emitter',
      simulationSpace: 'world',
      blendMode: 'normal',
      sprite: 'smoke_puff',
      ratePerSec: 8,
      maxParticles: 28,
      lifeMinMs: 2600,
      lifeMaxMs: 4200,
      sizeMin: 110,
      sizeMax: 220,
      speedMin: 90,
      speedMax: 180,
      angleMinDeg: 170,
      angleMaxDeg: 190,
      color: 'dim',
      colorStops: [
        { t: 0, color: 'dim', alpha: 0 },
        { t: 0.4, color: 'dim', alpha: 0.14 },
        { t: 1, color: 'dim', alpha: 0 }
      ],
      shape: { kind: 'viewport_fill' },
      behaviors: [{ kind: 'spin', params: { speedDeg: 12 } }]
    }
  ]
}
