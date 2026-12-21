import { octavesNoise } from 'agent_map_gen/Noise.js'
import { LAND, VOID, regionsOf } from 'agent_map_gen/LandShape.js'
import { binaryOf, setLand } from 'agent_map_gen'
import { cloneMap, type MapInputSpec, type GraphNodeIO, type GraphNodeResult, type MapOutputSpec } from '@shared/graphTypes'
import { MapNodeDef, registerMapNode } from '@shared/extensions/mapGen/nodes'
import { fieldIn, intIn, intPickIn, numIn, pickIn, rangeIn } from '../io'
import { mapOut, requiredMap, shapeOr } from '../passKit'
import { MapPort } from '../ports'

export class CoastPassNode extends MapNodeDef {
  readonly id = 'coast_pass'
  readonly label = 'Coast & Edge Pass'
  readonly group = 'Terrain & Hydrology'
  readonly order = 110
  readonly seeded = true
  readonly description = 'Roughens coastlines with noise, prunes tiny speckles, and rebuilds the beach / shallows rings.'
  readonly inputs: readonly MapInputSpec[] = [
    requiredMap('terrain', 'Map', 'The map whose coast is reworked.'),
    fieldIn('land', 'Land', 'Replaces the map’s land'),
    rangeIn('roughness', 'Coast Roughness', [0.25, 0.5], { min: 0, max: 1, step: 0.05 }, 'Coast'),
    rangeIn('bandWidth', 'Coast Width', [2, 5], { min: 1, max: 10, step: 1 }, 'Coast'),
    intIn('octaves', 'Octaves', 3, { min: 1, max: 5, step: 1 }, undefined, 'Coast'),
    rangeIn('minIsland', 'Min Island Cells', [8, 24], { min: 0, max: 200, step: 4 }, 'Cleanup'),
    intIn('rings', 'Beach / Shallows Rings', 2, { min: 0, max: 2, step: 1 }, undefined, 'Cleanup')
  ]
  readonly outputs: readonly MapOutputSpec[] = [new MapPort('terrain', 'Map + Coast', { hint: 'Map with coast rings' })]

  evaluate(io: GraphNodeIO): GraphNodeResult {
    const src = io.input('terrain')
    if (src?.kind !== 'map') return {}
    const { width: w, height: h } = src.map
    const land = shapeOr(io, 'land', src.map, w, h)
    if (!land) {
      io.issue('The map has no land channel; wire Land')
      return {}
    }
    const bin = binaryOf(land)
    const roughness = pickIn(io, 'roughness', 0.35)
    const band = Math.max(1, intPickIn(io, 'bandWidth', 3))
    const octaves = Math.max(1, Math.round(numIn(io, 'octaves', 3)))
    const minIsland = Math.max(0, intPickIn(io, 'minIsland', 12))
    const rings = Math.max(0, Math.min(2, Math.round(numIn(io, 'rings', 2))))
    if (roughness > 0) {
      const before = new Uint8Array(bin)
      for (let y = 1; y < h - 1; y++) {
        for (let x = 1; x < w - 1; x++) {
          const idx = y * w + x
          const own = before[idx]
          let nearCoast = false
          for (let dy = -band; dy <= band && !nearCoast; dy++) {
            for (let dx = -band; dx <= band && !nearCoast; dx++) {
              const nx = x + dx
              const ny = y + dy
              if (nx >= 0 && ny >= 0 && nx < w && ny < h && before[ny * w + nx] !== own) nearCoast = true
            }
          }
          if (!nearCoast) continue
          const n = octavesNoise(io.seed + 3119, x, y, octaves, 0.14, 0.55)
          if (own === LAND && n < roughness * 0.6) bin[idx] = VOID
          else if (own === VOID && n > 1 - roughness * 0.52) bin[idx] = LAND
        }
      }
    }
    if (minIsland > 0) for (const region of regionsOf(bin, w, h)) if (region.length < minIsland) for (const idx of region) bin[idx] = VOID
    const out = setLand(cloneMap(src.map), bin, rings)
    return { terrain: mapOut(out) }
  }
}

registerMapNode(new CoastPassNode())
