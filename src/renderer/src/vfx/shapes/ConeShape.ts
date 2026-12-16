import type { ExtensionParamField } from '@shared/extensions/paramSchema'
import { registerSpawnShape, VfxSpawnShapeDef, type ShapeSampleContext } from './registry'

export class ConeShape extends VfxSpawnShapeDef {
  readonly id = 'cone'
  readonly label = 'Cone / Fan'
  readonly group = 'Geometric'
  readonly icon = 'Triangle'
  readonly description = 'Directional wedge or fan area (breath weapons, sprays)'
  readonly order = 50
  readonly params: readonly ExtensionParamField[] = [
    { kind: 'number', id: 'length', label: 'Length', min: 10, max: 500, step: 5, unit: 'px', default: 90 },
    { kind: 'number', id: 'angle', label: 'Spread', min: 5, max: 360, step: 5, unit: '°', default: 45 },
    { kind: 'number', id: 'direction', label: 'Direction', min: -180, max: 180, step: 5, unit: '°', default: -90 }
  ]
  readonly defaultParams = { length: 90, angle: 45, direction: -90 }

  sample({ origin, scale, shape }: ShapeSampleContext): { x: number; y: number } {
    const length = (typeof shape.length === 'number' ? shape.length : 90) * scale
    const angleDeg = typeof shape.angle === 'number' ? shape.angle : 45
    const directionDeg = typeof shape.direction === 'number' ? shape.direction : -90

    const halfSpread = (angleDeg * Math.PI) / 360
    const baseDir = (directionDeg * Math.PI) / 180
    const theta = baseDir + (Math.random() * 2 - 1) * halfSpread
    const dist = Math.sqrt(Math.random()) * length

    return {
      x: origin.x + Math.cos(theta) * dist,
      y: origin.y + Math.sin(theta) * dist
    }
  }
}

registerSpawnShape(new ConeShape(), 'builtin')
