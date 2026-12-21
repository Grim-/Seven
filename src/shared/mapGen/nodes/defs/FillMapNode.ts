import {
  biomeCodesAt,
  bindBiome,
  blankMap,
  cloneMap,
  compAt,
  isGrid,
  rederiveTiles,
  type GraphNodeIO,
  type GraphNodeLook,
  type GraphNodeResult,
  type MapInputSpec,
  type MapOutputSpec
} from '@shared/graphTypes'
import { MapNodeDef, registerMapNode } from '@shared/extensions/mapGen/nodes'
import { identityOf, numIn } from '../io'
import { BiomePort, BoolPort, FloatPort, MapPort } from '../ports'

export class FillMapNode extends MapNodeDef {
  readonly id = 'fill_map'
  readonly label = 'Fill Map'
  readonly group = 'Paint & Layer'
  readonly order = 230
  readonly description =
    'Fills a Map with a Biome or Tile (pick None to clear to transparent Empty). Leave Mask unwired to fill the whole map, or wire a Mask with optional Invert and Outside Fill.'
  readonly inputs: readonly MapInputSpec[] = [
    new MapPort('in', 'Map', { hint: 'Map to fill (optional: starts from a blank map if unwired).', optional: true }),
    new BiomePort('fill', 'Fill', { hint: 'Biome or Tile to write (None clears to transparent Empty).', stored: 'fresh_water' }),
    new FloatPort('mask', 'Mask', { hint: 'Optional: 0.5 or more is in. Unwired fills the whole map.', optional: true }),
    new BoolPort('invert', 'Invert Mask', { default: false, section: 'Mask', hint: 'Apply Fill outside the mask (< 0.5) instead of inside.' }),
    new BiomePort('outside', 'Outside Fill', { hint: 'Optional Biome or Tile for the opposite side of the mask.', optional: true, section: 'Mask' })
  ]
  readonly outputs: readonly MapOutputSpec[] = [new MapPort('out', 'Map')]
  readonly look: GraphNodeLook = { picture: 'out' }

  evaluate(io: GraphNodeIO): GraphNodeResult {
    const src = io.input('in')
    const mask = io.input('mask')
    const fill = identityOf(io, 'fill')
    const outside = identityOf(io, 'outside')
    if (!fill && !outside) return {}
    if (io.wired?.('in') && src?.kind !== 'map') {
      io.issue('Wired Map input produced no map — aborted fill to avoid wiping the map')
      return {}
    }

    const baseMap =
      src?.kind === 'map'
        ? src.map
        : mask?.kind === 'number' && isGrid(mask.lanes[0])
          ? blankMap(mask.lanes[0].width, mask.lanes[0].height, io.seed)
          : blankMap(io.width, io.height, io.seed)

    if (mask?.kind !== 'number') {
      return fill ? { out: { kind: 'map', map: bindBiome(baseMap, fill) } } : { out: { kind: 'map', map: baseMap } }
    }

    const invert = numIn(io, 'invert', 0) > 0
    const maskLane = mask.lanes[0]
    const out = cloneMap(baseMap)
    const { width } = out
    for (let i = 0; i < out.tiles.length; i++) {
      const inside = (compAt(maskLane, i, width) >= 0.5) !== invert
      const chosen = inside ? fill : outside
      if (!chosen) continue
      const codes = biomeCodesAt(chosen, i, width)
      out.biome.id[i] = codes.id
      out.biome.main[i] = codes.main
    }
    return { out: { kind: 'map', map: rederiveTiles(out) } }
  }
}

registerMapNode(new FillMapNode())
