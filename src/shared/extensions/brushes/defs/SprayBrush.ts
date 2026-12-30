import { BrushShapeDef, brushHash, type BrushCursorStyle } from '../types'
import { registerBrushShape } from '../registry'

/**
 * Radial splatter / airbrush stipple — dense near the center and fading into scattered droplets
 * toward the perimeter, ideal for weathered paths, pebbles, moss, and natural ground variation.
 */
export class SprayBrush extends BrushShapeDef {
  readonly id = 'spray'
  readonly label = 'Spray'
  readonly icon = 'CloudRain'
  readonly order = 45

  distanceAt(nx: number, ny: number, radius: number, col: number, row: number, seed: number): number {
    const d = Math.hypot(nx, ny) / radius
    if (d > 1) return d
    if (radius <= 0.6) return d
    const keepChance = Math.max(0.08, Math.pow(1 - d * 0.85, 1.45))
    const roll = (brushHash(col, row, seed + 5179) % 10000) / 10000
    return roll <= keepChance ? d : 2
  }

  override cursorStyle(sizePx: number): BrushCursorStyle {
    return { borderRadius: sizePx > 32 ? '9999px' : '0px', clipPath: 'none' }
  }
}

registerBrushShape(new SprayBrush())
