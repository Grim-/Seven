import type { VfxPrefab } from '../types'

export const FIREBALL_PREFAB: VfxPrefab = {
  id: 'fireball',
  name: 'Fireball',
  category: 'spell',
  space: 'projectile',
  looping: false,
  durationMs: 520,
  builtin: true,
  updatedAt: 0,
  motion: { kind: 'arc', speed: 680, arcHeight: 54 },
  subEmitters: [{ id: 'impact_blast', event: 'onImpact', prefabId: 'fireball_explosion', scale: 1 }],
  layers: [
    {
      id: 'fb_trail',
      name: 'Flame Trail Ribbon',
      kind: 'ribbon_trail',
      blendMode: 'add',
      ribbonWidth: 22,
      ribbonLength: 16,
      ribbonColor: 'amber'
    },
    {
      id: 'fb_core',
      name: 'Core Flame',
      kind: 'particle_emitter',
      simulationSpace: 'local',
      blendMode: 'add',
      sprite: 'soft_orb',
      ratePerSec: 90,
      bursts: [{ timeMs: 0, count: 10 }],
      maxParticles: 60,
      lifeMinMs: 120,
      lifeMaxMs: 240,
      sizeMin: 14,
      sizeMax: 28,
      speedMin: 10,
      speedMax: 45,
      angleMinDeg: 0,
      angleMaxDeg: 360,
      color: 'amber',
      colorStops: [
        { t: 0, color: 'ink', alpha: 1 },
        { t: 0.4, color: 'amber', alpha: 0.9 },
        { t: 1, color: 'alert', alpha: 0 }
      ],
      shape: { kind: 'circle_ring', radius: 6 }
    },
    {
      id: 'fb_embers',
      name: 'Trailing Embers',
      kind: 'particle_emitter',
      simulationSpace: 'world',
      blendMode: 'add',
      sprite: 'hard_spark',
      ratePerSec: 110,
      maxParticles: 120,
      lifeMinMs: 260,
      lifeMaxMs: 520,
      sizeMin: 4,
      sizeMax: 10,
      speedMin: 20,
      speedMax: 90,
      angleMinDeg: 0,
      angleMaxDeg: 360,
      color: 'accent',
      colorStops: [
        { t: 0, color: 'amber', alpha: 1 },
        { t: 0.6, color: 'alert', alpha: 0.8 },
        { t: 1, color: 'alert', alpha: 0 }
      ],
      shape: { kind: 'circle_ring', radius: 10 },
      behaviors: [
        { kind: 'drag', params: { drag: 0.92 } },
        { kind: 'gravity', params: { gx: 0, gy: -70 } }
      ]
    },
    {
      id: 'fb_light',
      name: 'Fireball Glow',
      kind: 'light_glow',
      blendMode: 'add',
      lightRadius: 120,
      lightIntensity: 0.85,
      lightFlicker: 0.18,
      lightColor: 'amber'
    }
  ]
}
