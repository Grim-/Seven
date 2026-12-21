import { bindBiome, blankMap, compAt, gridOf, numberValue, portType, type MapInputSpec, type GraphNodeIO, type GraphNodeResult, type MapOutputSpec, type PortType } from '@shared/graphTypes'
import { MapNodeDef, registerMapNode } from '@shared/extensions/mapGen/nodes'
import { identityOf, numIn } from '../io'
import { BiomePort, BoolPort, MapPort, PolyPort, Vec2Port } from '../ports'

export class PlaceStampNode extends MapNodeDef {
  readonly id = 'stamp_apply'
  readonly label = 'Place Stamp'
  readonly group = 'Stamps'
  readonly order = 220
  readonly description =
    'Puts a stamp (any number type at its own size) onto the map at a position: the Map with Fill where the stamp is 0.5 or more, and the placed stamp on its own (its values where it lands, 0 elsewhere).'
  readonly inputs: readonly MapInputSpec[] = [
    new MapPort('base', 'Map', { hint: 'Map to stamp onto', optional: true }),
    new PolyPort('mask', 'Stamp', { hint: 'What to place, at its own size.' }),
    new BiomePort('fill', 'Fill', { hint: 'Biome or Tile under the stamp', stored: 'fresh_water' }),
    new Vec2Port('offset', 'Position', { default: [0, 0], span: { min: -256, max: 256, step: 1 }, hint: 'X and Y in tiles.' }),
    new BoolPort('center', 'Center Stamp on Map', { default: true })
  ]
  readonly outputs: readonly MapOutputSpec[] = [
    new MapPort('map', 'Map', { hint: 'The map with Fill under the stamp.' }),
    new PolyPort('out', 'Placed', { hint: 'The stamp on the map, the same type as wired in.' })
  ]

  outputTypes(inputs: Readonly<Record<string, PortType | null>>): Partial<Record<string, PortType>> {
    return inputs.mask ? { out: portType(inputs.mask.type) } : {}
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
