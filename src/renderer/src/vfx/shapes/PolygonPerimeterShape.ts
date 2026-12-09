import { registerSpawnShape, type ShapeSampleContext, type SpawnShape } from './registry'

export class PolygonPerimeterShape implements SpawnShape {
  readonly kind = 'polygon_perimeter'
  sample({ origin, scale, shape }: ShapeSampleContext): { x: number; y: number } {
    const radius = (typeof shape.radius === 'number' ? shape.radius : 50) * scale
    const sides = Math.max(3, Math.floor(typeof shape.sides === 'number' ? shape.sides : 5))
    const rotation = ((typeof shape.rotation === 'number' ? shape.rotation : -90) * Math.PI) / 180

    const edge = Math.floor(Math.random() * sides)
    const t = Math.random()
    const step = (Math.PI * 2) / sides

    const a1 = rotation + edge * step
    const a2 = rotation + (edge + 1) * step

    const x1 = Math.cos(a1) * radius
    const y1 = Math.sin(a1) * radius
    const x2 = Math.cos(a2) * radius
    const y2 = Math.sin(a2) * radius

    return {
      x: origin.x + x1 + (x2 - x1) * t,
      y: origin.y + y1 + (y2 - y1) * t,
    }
  }
}

registerSpawnShape(new PolygonPerimeterShape())
