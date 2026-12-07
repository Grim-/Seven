import type { VfxPrefab } from '../types'

export const ECLIPSE_PREFAB: VfxPrefab = {
  id: 'weather_eclipse',
  name: 'Blood Eclipse',
  category: 'weather',
  space: 'screen',
  looping: true,
  durationMs: 0,
  warmupMs: 2400,
  builtin: true,
  updatedAt: 0,
  layers: [
    {
      id: 'eclipse_motes',
      name: 'Crimson Motes',
      kind: 'particle_emitter',
      simulationSpace: 'world',
      blendMode: 'add',
      sprite: 'soft_orb',
      ratePerSec: 24,
      maxParticles: 110,
      lifeMinMs: 2800,
      lifeMaxMs: 5200,
      sizeMin: 4,
      sizeMax: 12,
      speedMin: 16,
      speedMax: 44,
      angleMinDeg: -105,
      angleMaxDeg: -75,
      color: 'alert',
      colorStops: [
        { t: 0, color: 'alert', alpha: 0 },
        { t: 0.35, color: 'alert', alpha: 0.8 },
        { t: 0.8, color: 'purple', alpha: 0.55 },
        { t: 1, color: 'purple', alpha: 0 }
      ],
      shape: { kind: 'viewport_fill' },
      behaviors: [{ kind: 'wind_sway', params: { amplitude: 28, frequency: 1.3 } }]
    }
  ]
}
