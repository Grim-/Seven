import { registerSpawnShape, type ShapeSampleContext, type SpawnShape } from './registry'

export class SpiralShape implements SpawnShape {
  readonly kind = 'spiral'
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
      y: origin.y + Math.sin(angle) * r,
    }
  }
}

registerSpawnShape(new SpiralShape())
