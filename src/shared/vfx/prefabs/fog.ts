import type { VfxPrefab } from '../types'

export const FOG_PREFAB: VfxPrefab = {
  id: 'weather_fog',
  name: 'Creeping Fog',
  category: 'weather',
  space: 'screen',
  looping: true,
  durationMs: 0,
  warmupMs: 4000,
  builtin: true,
  updatedAt: 0,
  layers: [
    {
      id: 'fog_banks',
      name: 'Fog Banks',
      kind: 'particle_emitter',
      simulationSpace: 'world',
      blendMode: 'normal',
      sprite: 'smoke_puff',
      ratePerSec: 6,
      maxParticles: 34,
      lifeMinMs: 5500,
      lifeMaxMs: 9000,
      sizeMin: 160,
      sizeMax: 320,
      speedMin: 14,
      speedMax: 38,
      angleMinDeg: -10,
      angleMaxDeg: 10,
      color: 'ink',
      colorStops: [
        { t: 0, color: 'ink', alpha: 0 },
        { t: 0.35, color: 'ink', alpha: 0.14 },
        { t: 0.7, color: 'dim', alpha: 0.12 },
        { t: 1, color: 'dim', alpha: 0 }
      ],
      shape: { kind: 'viewport_fill' },
      behaviors: [{ kind: 'spin', params: { speedDeg: 6 } }]
    }
  ]
}
