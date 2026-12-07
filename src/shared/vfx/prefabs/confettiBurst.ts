import type { VfxPrefab } from '../types'

export const CONFETTI_BURST_PREFAB: VfxPrefab = {
  id: 'confetti_burst',
  name: 'Confetti Burst',
  category: 'prop',
  space: 'world',
  looping: false,
  durationMs: 1600,
  builtin: true,
  updatedAt: 0,
  layers: [
    {
      id: 'confetti_gold',
      name: 'Accent Confetti',
      kind: 'particle_emitter',
      simulationSpace: 'world',
      blendMode: 'normal',
      sprite: 'petal',
      ratePerSec: 0,
      bursts: [{ timeMs: 0, count: 32 }],
      maxParticles: 40,
      lifeMinMs: 850,
      lifeMaxMs: 1550,
      sizeMin: 7,
      sizeMax: 14,
      speedMin: 120,
      speedMax: 340,
      angleMinDeg: -155,
      angleMaxDeg: -25,
      color: 'accent',
      colorStops: [
        { t: 0, color: 'accent', alpha: 1 },
        { t: 0.8, color: 'amber', alpha: 0.95 },
        { t: 1, color: 'amber', alpha: 0 }
      ],
      shape: { kind: 'circle_ring', radius: 10 },
      behaviors: [
        { kind: 'drag', params: { drag: 0.95 } },
        { kind: 'gravity', params: { gx: 0, gy: 320 } },
        { kind: 'wind_sway', params: { amplitude: 40, frequency: 3 } },
        { kind: 'spin', params: { speedDeg: 260 } }
      ]
    },
    {
      id: 'confetti_cyan',
      name: 'Cyan & Ok Streamers',
      kind: 'particle_emitter',
      simulationSpace: 'world',
      blendMode: 'normal',
      sprite: 'star',
      ratePerSec: 0,
      bursts: [{ timeMs: 20, count: 24 }],
      maxParticles: 32,
      lifeMinMs: 800,
      lifeMaxMs: 1450,
      sizeMin: 6,
      sizeMax: 13,
      speedMin: 100,
      speedMax: 300,
      angleMinDeg: -165,
      angleMaxDeg: -15,
      color: 'cyan',
      colorStops: [
        { t: 0, color: 'cyan', alpha: 1 },
        { t: 0.5, color: 'ok', alpha: 0.95 },
        { t: 1, color: 'purple', alpha: 0 }
      ],
      shape: { kind: 'circle_ring', radius: 12 },
      behaviors: [
        { kind: 'drag', params: { drag: 0.95 } },
        { kind: 'gravity', params: { gx: 0, gy: 280 } },
        { kind: 'spin', params: { speedDeg: 210 } }
      ]
    }
  ]
}
