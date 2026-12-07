import type { VfxPrefab } from '../types'

export const FROST_SHARD_PREFAB: VfxPrefab = {
  id: 'frost_shard',
  name: 'Frost Shard',
  category: 'spell',
  space: 'projectile',
  looping: false,
  durationMs: 420,
  builtin: true,
  updatedAt: 0,
  motion: { kind: 'linear', speed: 820 },
  subEmitters: [{ id: 'frost_shatter', event: 'onImpact', prefabId: 'frost_shatter', scale: 1 }],
  layers: [
    {
      id: 'frost_ribbon',
      name: 'Ice Wake',
      kind: 'ribbon_trail',
      blendMode: 'add',
      ribbonWidth: 14,
      ribbonLength: 14,
      ribbonColor: 'cyan'
    },
    {
      id: 'frost_core',
      name: 'Crystal Mist',
      kind: 'particle_emitter',
      simulationSpace: 'world',
      blendMode: 'add',
      sprite: 'shard',
      ratePerSec: 80,
      maxParticles: 80,
      lifeMinMs: 220,
      lifeMaxMs: 460,
      sizeMin: 6,
      sizeMax: 14,
      speedMin: 18,
      speedMax: 75,
      angleMinDeg: 0,
      angleMaxDeg: 360,
      color: 'cyan',
      colorStops: [
        { t: 0, color: 'ink', alpha: 0.95 },
        { t: 0.5, color: 'cyan', alpha: 0.8 },
        { t: 1, color: 'cyan', alpha: 0 }
      ],
      shape: { kind: 'circle_ring', radius: 8 },
      behaviors: [{ kind: 'spin', params: { speedDeg: 180 } }]
    },
    {
      id: 'frost_glow',
      name: 'Frost Glow',
      kind: 'light_glow',
      blendMode: 'add',
      lightRadius: 95,
      lightIntensity: 0.7,
      lightColor: 'cyan'
    }
  ]
}
