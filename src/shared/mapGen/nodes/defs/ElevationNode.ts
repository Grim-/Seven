import { octavesNoise } from 'agent_map_gen/Noise.js'
import { cloneMap, type MapInputSpec, type GraphNodeIO, type GraphNodeResult, type MapOutputSpec } from '@shared/graphTypes'
import { MapNodeDef, registerMapNode } from '@shared/extensions/mapGen/nodes'
import { fieldIn, gridIn, intIn, numIn, pickIn, rangeIn } from '../io'
import { mapOut, requiredMap, shapeOr } from '../passKit'
import { MapPort } from '../ports'

export class ElevationNode extends MapNodeDef {
  readonly id = 'elevation_pass'
  readonly label = 'Elevation & Hills'
  readonly group = 'Terrain & Hydrology'
  readonly order = 120
  readonly seeded = true
  readonly description = 'Raises layered elevation (foothills, highlands, peaks) across land.'
  readonly inputs: readonly MapInputSpec[] = [
    requiredMap('terrain', 'Map', 'The map to raise hills on.'),
    fieldIn('land', 'Land', 'Where hills may rise'),
    fieldIn('mask', 'Where', 'Hill height per cell, 0–1'),
    rangeIn('scale', 'Mountain Scale', [0.04, 0.08], { min: 0.01, max: 0.25, step: 0.005 }, 'Relief'),
    intIn('octaves', 'Octaves', 4, { min: 1, max: 6, step: 1 }, undefined, 'Relief'),
    rangeIn('peakHeight', 'Peak Height', [18, 28], { min: 6, max: 32, step: 1 }, 'Relief'),
    rangeIn('ridgeBlend', 'Ridge Sharpness', [0.2, 0.55], { min: 0, max: 1, step: 0.05 }, 'Relief')
  ]
  readonly outputs: readonly MapOutputSpec[] = [new MapPort('terrain', 'Map + Height', { hint: 'The map with its height channel set.' })]

  evaluate(io: GraphNodeIO): GraphNodeResult {
    const src = io.input('terrain')
    if (src?.kind !== 'map') return {}
    const { width: w, height: h } = src.map
    const land = shapeOr(io, 'land', src.map, w, h)
    if (!land) {
      io.issue('The map has no land channel; wire Land')
      return {}
    }
    const region = gridIn(io, 'mask', w, h)
    const scale = pickIn(io, 'scale', 0.055)
    const octaves = Math.max(1, Math.round(numIn(io, 'octaves', 4)))
    const peak = pickIn(io, 'peakHeight', 24)
    const ridgeBlend = pickIn(io, 'ridgeBlend', 0.35)
    const height = new Float32Array(w * h)
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = y * w + x
        if (land[idx] < 0.5) continue
        const raw = octavesNoise(io.seed + 5171, io.column + x, io.row + y, octaves, scale, 0.55)
        const blended = raw * (1 - ridgeBlend) + (1 - Math.abs(raw * 2 - 1)) * ridgeBlend
        height[idx] = Math.max(0, (blended - 0.28) * peak * 1.45) * (region ? region[idx] : 1)
      }
    }
    const out = cloneMap(src.map)
    out.channels.height = height
    return { terrain: mapOut(out) }
  }
}

registerMapNode(new ElevationNode())
