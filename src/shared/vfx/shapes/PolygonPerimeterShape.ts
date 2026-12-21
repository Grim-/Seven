import type { ExtensionParamField } from '@shared/extensions/paramSchema'
import { registerSpawnShape, VfxSpawnShapeDef, type ShapeSampleContext } from './registry'

export class PolygonPerimeterShape extends VfxSpawnShapeDef {
  readonly id = 'polygon_perimeter'
  readonly label = 'Polygon Perimeter'
  readonly group = 'Geometric'
  readonly icon = 'Hexagon'
  readonly description = 'Emit along the edges of a regular polygon (wards, runes, hexes)'
  readonly order = 70
  readonly params: readonly ExtensionParamField[] = [
    { kind: 'number', id: 'radius', label: 'Radius', min: 8, max: 400, step: 4, unit: 'px', default: 50 },
    { kind: 'number', id: 'sides', label: 'Sides', min: 3, max: 12, step: 1, default: 6 },
    { kind: 'number', id: 'rotation', label: 'Rotation', min: -180, max: 180, step: 5, unit: '°', default: -90 }
  ]
  readonly defaultParams = { radius: 50, sides: 6, rotation: -90 }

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
      y: origin.y + y1 + (y2 - y1) * t
    }
  }
}

registerSpawnShape(new PolygonPerimeterShape(), 'builtin')
