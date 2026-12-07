import type { VfxPrefab } from '../types'

export const ARCANE_PULSE_PREFAB: VfxPrefab = {
  id: 'arcane_pulse',
  name: 'Arcane Pulse',
  category: 'spell',
  space: 'world',
  looping: false,
  durationMs: 900,
  builtin: true,
  updatedAt: 0,
  layers: [
    {
      id: 'arcane_ring',
      name: 'Runic Wave',
      kind: 'particle_emitter',
      simulationSpace: 'world',
      blendMode: 'add',
      sprite: 'ring',
      ratePerSec: 0,
      bursts: [
        { timeMs: 0, count: 1 },
        { timeMs: 140, count: 1 }
      ],
      maxParticles: 6,
      lifeMinMs: 520,
      lifeMaxMs: 520,
      sizeMin: 28,
      sizeMax: 28,
      speedMin: 0,
      speedMax: 0,
      color: 'purple',
      colorStops: [
        { t: 0, color: 'ink', alpha: 0.9 },
        { t: 0.5, color: 'purple', alpha: 0.7 },
        { t: 1, color: 'cyan', alpha: 0 }
      ],
      sizeCurve: [
        { t: 0, value: 0.4 },
        { t: 1, value: 3.8 }
      ],
      shape: { kind: 'point' }
    },
    {
      id: 'arcane_stars',
      name: 'Astral Motes',
      kind: 'particle_emitter',
      simulationSpace: 'world',
      blendMode: 'add',
      sprite: 'star',
      ratePerSec: 0,
      bursts: [{ timeMs: 0, count: 28 }],
      maxParticles: 40,
      lifeMinMs: 420,
      lifeMaxMs: 880,
      sizeMin: 6,
      sizeMax: 16,
      speedMin: 60,
      speedMax: 210,
      angleMinDeg: 0,
      angleMaxDeg: 360,
      color: 'purple',
      colorStops: [
        { t: 0, color: 'ink', alpha: 1 },
        { t: 0.5, color: 'purple', alpha: 0.9 },
        { t: 1, color: 'cyan', alpha: 0 }
      ],
      shape: { kind: 'circle_ring', radius: 18 },
      behaviors: [
        { kind: 'drag', params: { drag: 0.92 } },
        { kind: 'spin', params: { speedDeg: 140 } }
      ]
    },
    {
      id: 'arcane_glow',
      name: 'Arcane Aura',
      kind: 'light_glow',
      durationMs: 750,
      blendMode: 'add',
      lightRadius: 150,
      lightIntensity: 0.75,
      lightColor: 'purple'
    }
  ]
}
