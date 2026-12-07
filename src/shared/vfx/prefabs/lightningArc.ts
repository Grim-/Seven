import type { VfxPrefab } from '../types'

export const LIGHTNING_ARC_PREFAB: VfxPrefab = {
  id: 'lightning_arc',
  name: 'Lightning Bolt',
  category: 'spell',
  space: 'projectile',
  looping: false,
  durationMs: 320,
  builtin: true,
  updatedAt: 0,
  motion: { kind: 'beam', speed: 1800, jitter: 22 },
  layers: [
    {
      id: 'bolt_ribbon',
      name: 'Arc Ribbon',
      kind: 'ribbon_trail',
      blendMode: 'add',
      ribbonWidth: 12,
      ribbonLength: 18,
      ribbonColor: 'cyan'
    },
    {
      id: 'bolt_sparks',
      name: 'Electric Sparks',
      kind: 'particle_emitter',
      simulationSpace: 'world',
      blendMode: 'add',
      sprite: 'hard_spark',
      ratePerSec: 120,
      bursts: [{ timeMs: 0, count: 22 }],
      maxParticles: 90,
      lifeMinMs: 180,
      lifeMaxMs: 420,
      sizeMin: 5,
      sizeMax: 12,
      speedMin: 140,
      speedMax: 360,
      angleMinDeg: 0,
      angleMaxDeg: 360,
      color: 'cyan',
      colorStops: [
        { t: 0, color: 'ink', alpha: 1 },
        { t: 0.4, color: 'cyan', alpha: 0.9 },
        { t: 1, color: 'purple', alpha: 0 }
      ],
      shape: { kind: 'point' },
      behaviors: [
        { kind: 'drag', params: { drag: 0.9 } },
        { kind: 'align_velocity', params: {} }
      ]
    },
    {
      id: 'bolt_flash',
      name: 'Lightning Flash',
      kind: 'screen_fx',
      durationMs: 240,
      screenImpactId: 'lightning',
      screenIntensity: 0.55
    }
  ]
}
