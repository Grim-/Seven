import type { ExtensionParamField } from '@shared/extensions/paramSchema'
import { registerSpawnShape, VfxSpawnShapeDef, type ShapeSampleContext } from './registry'

export class SpiralShape extends VfxSpawnShapeDef {
  readonly id = 'spiral'
  readonly label = 'Spiral Vortex'
  readonly group = 'Geometric'
  readonly icon = 'Orbit'
  readonly description = 'Multi-arm Archimedean spiral (portals, arcane swirls)'
  readonly order = 60
  readonly params: readonly ExtensionParamField[] = [
    { kind: 'number', id: 'radius', label: 'Max Radius', min: 8, max: 400, step: 4, unit: 'px', default: 60 },
    { kind: 'number', id: 'turns', label: 'Turns', min: 0.5, max: 8, step: 0.25, default: 2.5 },
    { kind: 'number', id: 'arms', label: 'Arms', min: 1, max: 8, step: 1, default: 2 },
    { kind: 'number', id: 'spread', label: 'Jitter', min: 0, max: 40, step: 1, unit: 'px', default: 4 }
  ]
  readonly defaultParams = { radius: 60, turns: 2.5, arms: 2, spread: 4 }

  sample({ origin, scale, shape }: ShapeSampleContext): { x: number; y: number } {
    const maxRadius = (typeof shape.radius === 'number' ? shape.radius : 60) * scale
    const turns = typeof shape.turns === 'number' ? shape.turns : 2.5
    const arms = Math.max(1, Math.floor(typeof shape.arms === 'number' ? shape.arms : 1))
    const spread = (typeof shape.spread === 'number' ? shape.spread : 4) * scale

    const t = Math.random()
    const armOffset = (Math.floor(Math.random() * arms) / arms) * Math.PI * 2
    const angle = t * turns * Math.PI * 2 + armOffset
    const r = t * maxRadius + (Math.random() - 0.5) * spread

    return {
      x: origin.x + Math.cos(angle) * r,
      y: origin.y + Math.sin(angle) * r
    }
  }
}

registerSpawnShape(new SpiralShape(), 'builtin')
