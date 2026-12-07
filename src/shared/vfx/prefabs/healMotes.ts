import type { VfxPrefab } from '../types'

export const HEAL_MOTES_PREFAB: VfxPrefab = {
  id: 'heal_motes',
  name: 'Healing Motes',
  category: 'spell',
  space: 'world',
  looping: false,
  durationMs: 1100,
  builtin: true,
  updatedAt: 0,
  layers: [
    {
      id: 'heal_ring',
      name: 'Restoration Ring',
      kind: 'particle_emitter',
      simulationSpace: 'world',
      blendMode: 'add',
      sprite: 'ring',
      ratePerSec: 0,
      bursts: [{ timeMs: 0, count: 1 }],
      maxParticles: 4,
      lifeMinMs: 650,
      lifeMaxMs: 650,
      sizeMin: 30,
      sizeMax: 30,
      speedMin: 0,
      speedMax: 0,
      color: 'ok',
      colorStops: [
        { t: 0, color: 'ok', alpha: 0.8 },
        { t: 1, color: 'ok', alpha: 0 }
      ],
      sizeCurve: [
        { t: 0, value: 0.5 },
        { t: 1, value: 3.1 }
      ],
      shape: { kind: 'point' }
    },
    {
      id: 'heal_orbs',
      name: 'Rising Light',
      kind: 'particle_emitter',
      simulationSpace: 'world',
      blendMode: 'add',
      sprite: 'star',
      ratePerSec: 40,
      bursts: [{ timeMs: 0, count: 18 }],
      maxParticles: 70,
      lifeMinMs: 550,
      lifeMaxMs: 1050,
      sizeMin: 6,
      sizeMax: 16,
      speedMin: 35,
      speedMax: 110,
      angleMinDeg: -115,
      angleMaxDeg: -65,
      color: 'ok',
      colorStops: [
        { t: 0, color: 'ink', alpha: 0 },
        { t: 0.25, color: 'ok', alpha: 0.95 },
        { t: 0.85, color: 'ok', alpha: 0.7 },
        { t: 1, color: 'ok', alpha: 0 }
      ],
      shape: { kind: 'circle_ring', radius: 34 },
      behaviors: [{ kind: 'wind_sway', params: { amplitude: 24, frequency: 2.6 } }]
    },
    {
      id: 'heal_glow',
      name: 'Sanctuary Glow',
      kind: 'light_glow',
      durationMs: 900,
      blendMode: 'add',
      lightRadius: 140,
      lightIntensity: 0.7,
      lightColor: 'ok'
    }
  ]
}
