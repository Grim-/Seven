import type { VfxPrefab } from '../types'

export const FROST_SHATTER_PREFAB: VfxPrefab = {
  id: 'frost_shatter',
  name: 'Frost Shatter',
  category: 'spell',
  space: 'world',
  looping: false,
  durationMs: 800,
  builtin: true,
  updatedAt: 0,
  layers: [
    {
      id: 'shatter_ring',
      name: 'Frost Ring',
      kind: 'particle_emitter',
      simulationSpace: 'world',
      blendMode: 'add',
      sprite: 'ring',
      ratePerSec: 0,
      bursts: [{ timeMs: 0, count: 1 }],
      maxParticles: 4,
      lifeMinMs: 320,
      lifeMaxMs: 320,
      sizeMin: 26,
      sizeMax: 26,
      speedMin: 0,
      speedMax: 0,
      color: 'cyan',
      colorStops: [
        { t: 0, color: 'ink', alpha: 0.9 },
        { t: 1, color: 'cyan', alpha: 0 }
      ],
      sizeCurve: [
        { t: 0, value: 0.4 },
        { t: 1, value: 3.4 }
      ],
      shape: { kind: 'point' }
    },
    {
      id: 'shatter_shards',
      name: 'Ice Shards',
      kind: 'particle_emitter',
      simulationSpace: 'world',
      blendMode: 'add',
      sprite: 'shard',
      ratePerSec: 0,
      bursts: [{ timeMs: 0, count: 28 }],
      maxParticles: 40,
      lifeMinMs: 380,
      lifeMaxMs: 760,
      sizeMin: 6,
      sizeMax: 16,
      speedMin: 110,
      speedMax: 320,
      angleMinDeg: 0,
      angleMaxDeg: 360,
      color: 'cyan',
      colorStops: [
        { t: 0, color: 'ink', alpha: 1 },
        { t: 0.5, color: 'cyan', alpha: 0.85 },
        { t: 1, color: 'cyan', alpha: 0 }
      ],
      shape: { kind: 'circle_ring', radius: 10 },
      behaviors: [
        { kind: 'drag', params: { drag: 0.92 } },
        { kind: 'gravity', params: { gx: 0, gy: 180 } },
        { kind: 'spin', params: { speedDeg: 240 } }
      ]
    }
  ]
}
