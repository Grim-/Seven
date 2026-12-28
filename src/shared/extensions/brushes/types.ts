import { areaHolds } from '../../mapLayers/area'
import { tileNumber } from '../../mapLayers/chunk'
import type { TileArea } from '../../mapLayers/collision'
import type { RegisteredExtension } from '../registry'

export interface BrushSampleOptions {
  /** 0 = hard edge, 1 = full gradient drop-off from center to perimeter */
  falloff: number
  /** 0.05..1 overall scatter density (1 = solid fill, <1 = noise scatter) */
  density: number
  seed: number
}

export interface BrushCursorStyle {
  borderRadius: string
  clipPath: string
}

export function brushHash(x: number, y: number, seed = 1337): number {
  let h = (seed ^ (x * 374761393) ^ (y * 668265263)) >>> 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return (h ^ (h >>> 16)) >>> 0
}

/**
 * Base class for all modular brush shapes.
 * To add a new brush shape, extend `BrushShapeDef`, drop the file into `src/shared/extensions/brushes/defs/`,
 * and call `registerBrushShape(new MyBrush())`.
 */
export abstract class BrushShapeDef implements RegisteredExtension {
  abstract readonly id: string
  abstract readonly label: string
  abstract readonly icon: string
  readonly order: number = 100

  /**
   * Returns normalized distance `0..1` from the brush center (`<= 1` = inside shape, `> 1` = outside).
   */
  abstract distanceAt(nx: number, ny: number, radius: number, col: number, row: number, seed: number): number

  cursorStyle(_sizePx: number): BrushCursorStyle {
    return { borderRadius: '0px', clipPath: 'none' }
  }

  /** Adds the tiles (`tileNumber`) the brush covers, centred on a tile, that lie in `area`. */
  sampleInto(out: Set<number>, cx: number, cy: number, brushSize: number, area: TileArea, opts: BrushSampleOptions): void {
    const half = (brushSize - 1) / 2
    const radius = Math.max(0.5, brushSize / 2)
    const offset = Math.floor(brushSize / 2)
    const falloff = Math.max(0, Math.min(1, opts.falloff))
    const density = Math.max(0.05, Math.min(1, opts.density))

    for (let dy = 0; dy < brushSize; dy++) {
      const r = cy - offset + dy
      const ny = dy - half
      for (let dx = 0; dx < brushSize; dx++) {
        const c = cx - offset + dx
        if (!areaHolds(area, c, r)) continue
        const nx = dx - half
        const distNorm = this.distanceAt(nx, ny, radius, c, r, opts.seed)
        if (distNorm > 1) continue

        if (falloff > 0 || density < 1) {
          const edgeStart = 1 - falloff
          const falloffWeight =
            falloff <= 0 || distNorm <= edgeStart
              ? 1
              : Math.max(0, 1 - (distNorm - edgeStart) / Math.max(0.001, falloff))
          const chance = density * falloffWeight
          if (chance < 1) {
            const rnd = (brushHash(c, r, opts.seed) % 10000) / 10000
            if (rnd > chance) continue
          }
        }
        out.add(tileNumber(c, r))
      }
    }
  }
}
