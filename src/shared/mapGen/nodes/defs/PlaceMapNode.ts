import { binaryOf, setLand } from 'agent_map_gen'
import { cloneMap, compAt, rederiveTiles, type MapInputSpec, type GraphNodeIO, type GraphNodeLook, type GraphNodeResult, type MapOutputSpec } from '@shared/graphTypes'
import { MapNodeDef, registerMapNode } from '@shared/extensions/mapGen/nodes'
import { COAST_RING_REACH, numIn, placeOf } from '../io'
import { BoolPort, FloatPort, MapPort, Vec2Port, mapOutPort } from '../ports'

export class PlaceMapNode extends MapNodeDef {
  readonly id = 'place_map'
  readonly label = 'Place Map'
  readonly group = 'Paint & Layer'
  readonly order = 225
  readonly description = 'Puts one map onto another at a position and scale: its channels and Biomes replace the base’s wherever it has a Biome or Tile (or where Mask is on).'
  readonly inputs: readonly MapInputSpec[] = [
    new MapPort('base', 'Base', { hint: 'Map to place onto' }),
    new MapPort('piece', 'Piece', { hint: 'Map to place', ownSize: true }),
    new FloatPort('mask', 'Mask', { hint: 'Piece cells to place', optional: true, ownSize: true }),
    new Vec2Port('offset', 'Position', { default: [0, 0], span: { min: -256, max: 256, step: 1 }, hint: 'X, Y in tiles' }),
    new FloatPort('scale', 'Scale', { hint: 'Piece size ×', default: 1, span: { min: 0.25, max: 4, step: 0.05 } }),
    new BoolPort('center', 'Center', { default: true })
  ]
  readonly outputs: readonly MapOutputSpec[] = [mapOutPort()]
  /** Rebuilding the coast rings around placed land reads two cells further. */
  readonly reach = (): number => COAST_RING_REACH
  readonly look: GraphNodeLook = { picture: 'out' }

  evaluate(io: GraphNodeIO): GraphNodeResult {
    const base = io.input('base')
    const piece = io.input('piece')
    if (base?.kind !== 'map' || piece?.kind !== 'map') return {}
    const b = base.map
    const p = piece.map
    const mask = io.input('mask')
    const scale = Math.max(0.05, numIn(io, 'scale', 1))
    const sw = Math.max(1, Math.round(p.width * scale))
    const sh = Math.max(1, Math.round(p.height * scale))
    const center = numIn(io, 'center', 1) > 0
    // The piece's place is in the whole map; the part worked out takes the cells of it that fall inside.
    const { column, row, whole } = placeOf(io, b.width, b.height)
    const ox = Math.round(numIn(io, 'offset', 0, 0)) + (center ? Math.floor((whole.width - sw) / 2) : 0) - column
    const oy = Math.round(numIn(io, 'offset', 0, 1)) + (center ? Math.floor((whole.height - sh) / 2) : 0) - row
    const out = cloneMap(b)
    const size = b.width * b.height
    for (const name of Object.keys(p.channels)) out.channels[name] ??= new Float32Array(size)
    for (let y = Math.max(0, -oy); y < Math.min(sh, b.height - oy); y++) {
      const ty = oy + y
      const py = Math.min(p.height - 1, Math.floor(y / scale))
      for (let x = Math.max(0, -ox); x < Math.min(sw, b.width - ox); x++) {
        const tx = ox + x
        const pi = py * p.width + Math.min(p.width - 1, Math.floor(x / scale))
        const on = mask?.kind === 'number' ? compAt(mask.lanes[0], pi, p.width) >= 0.5 : p.biome.id[pi] !== 0 || p.biome.main[pi] !== 0
        if (!on) continue
        const ti = ty * b.width + tx
        for (const [name, values] of Object.entries(p.channels)) out.channels[name][ti] = values[pi]
        out.biome.id[ti] = p.biome.id[pi]
        out.biome.main[ti] = p.biome.main[pi]
      }
    }
    const land = p.channels.land ? setLand(out, binaryOf(out.channels.land)) : out
    return { out: { kind: 'map', map: rederiveTiles(land) } }
  }
}

registerMapNode(new PlaceMapNode())
