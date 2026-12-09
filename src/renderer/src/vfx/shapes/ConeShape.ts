import { registerSpawnShape, type ShapeSampleContext, type SpawnShape } from './registry'

export class ConeShape implements SpawnShape {
  readonly kind = 'cone'
  sample({ origin, scale, shape }: ShapeSampleContext): { x: number; y: number } {
    const length = (typeof shape.length === 'number' ? shape.length : 90) * scale
    const angleDeg = typeof shape.angle === 'number' ? shape.angle : 45
    const directionDeg = typeof shape.direction === 'number' ? shape.direction : -90 // -90 = up

    const halfSpread = (angleDeg * Math.PI) / 360
    const baseDir = (directionDeg * Math.PI) / 180
    const theta = baseDir + (Math.random() * 2 - 1) * halfSpread
    const dist = Math.sqrt(Math.random()) * length // uniform area distribution

    return {
      x: origin.x + Math.cos(theta) * dist,
      y: origin.y + Math.sin(theta) * dist,
    }
  }
}

registerSpawnShape(new ConeShape())
