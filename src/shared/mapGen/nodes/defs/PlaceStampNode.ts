import { bindBiome, blankMap, compAt, gridOf, numberValue, type GraphInputSpec, type GraphNodeIO, type GraphNodeResult, type GraphOutputSpec, type PortType } from '@shared/graphTypes'
import { MapNodeDef, registerMapNode } from '@shared/extensions/mapGen/nodes'
import { MAP_INPUT, MAP_TYPE, boolIn, identityIn, identityOf, numIn, vec2In } from '../io'

export class PlaceStampNode extends MapNodeDef {
  readonly id = 'stamp_apply'
  readonly label = 'Place Stamp'
  readonly group = 'Combiners'
  readonly order = 220
  readonly description =
    'Puts a stamp (any number type at its own size) onto the map at a position: the Map with Fill where the stamp is 0.5 or more, and the placed stamp on its own (its values where it lands, 0 elsewhere).'
  readonly inputs: readonly GraphInputSpec[] = [
    { ...MAP_INPUT, id: 'base', hint: 'Map to stamp onto' },
    { id: 'mask', label: 'Stamp', hint: 'What to place, at its own size.', type: { type: 'poly', rank: 'any' } },
    identityIn('fill', 'Fill', 'Biome or Tile under the stamp', 'fresh_water'),
    vec2In('offset', 'Position', [0, 0], { min: -256, max: 256, step: 1 }, 'X and Y in tiles.'),
    boolIn('center', 'Center Stamp on Map', true)
  ]
  readonly outputs: readonly GraphOutputSpec[] = [
    { id: 'map', label: 'Map', hint: 'The map with Fill under the stamp.', type: MAP_TYPE },
    { id: 'out', label: 'Placed', hint: 'The stamp on the map, the same type as wired in.', type: { type: 'poly', rank: 'any' } }
  ]

  outputTypes(inputs: Readonly<Record<string, PortType | null>>): Partial<Record<string, PortType>> {
    return inputs.mask ? { out: { type: inputs.mask.type, rank: 'field' } } : {}
  }

  evaluate(io: GraphNodeIO): GraphNodeResult {
    const base = io.input('base')
    const { width: w, height: h } = base?.kind === 'map' ? base.map : io
    const stampValue = io.input('mask')
    if (stampValue?.kind !== 'number') {
      if (stampValue) io.issue('Stamp takes a number type')
      return {}
    }
    const rawOx = Math.round(numIn(io, 'offset', 0, 0))
    const rawOy = Math.round(numIn(io, 'offset', 0, 1))
    const center = numIn(io, 'center', 1) > 0
    const lanes = stampValue.lanes.map((comp) => {
      const sw = typeof comp === 'number' ? w : comp.width
      const sh = typeof comp === 'number' ? h : comp.height
      const ox = center ? Math.floor((w - sw) / 2) + rawOx : rawOx
      const oy = center ? Math.floor((h - sh) / 2) + rawOy : rawOy
      const out = new Float32Array(w * h)
      for (let sy = 0; sy < sh; sy++) {
        const ty = oy + sy
        if (ty < 0 || ty >= h) continue
        for (let sx = 0; sx < sw; sx++) {
          const tx = ox + sx
          if (tx >= 0 && tx < w) out[ty * w + tx] = typeof comp === 'number' ? comp : comp.values[sy * sw + sx]
        }
      }
      return gridOf(w, h, out)
    })
    const fill = identityOf(io, 'fill')
    const ground = base?.kind === 'map' ? base.map : blankMap(w, h, io.seed)
    const placed = lanes[0]
    return {
      out: numberValue(stampValue.type, lanes),
      ...(fill && placed ? { map: { kind: 'map' as const, map: bindBiome(ground, fill, (i) => compAt(placed, i, w) >= 0.5) } } : {})
    }
  }
}

registerMapNode(new PlaceStampNode())
