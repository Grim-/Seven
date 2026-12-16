import { binaryOf, setLand } from 'agent_map_gen'
import { cloneMap, compAt, rederiveTiles, type GraphInputSpec, type GraphNodeIO, type GraphNodeLook, type GraphNodeResult, type GraphOutputSpec } from '@shared/graphTypes'
import { MapNodeDef, registerMapNode } from '@shared/extensions/mapGen/nodes'
import { MAP_TYPE, boolIn, numIn, vec2In } from '../io'

export class PlaceMapNode extends MapNodeDef {
  readonly id = 'place_map'
  readonly label = 'Place Map'
  readonly group = 'Combiners'
  readonly order = 225
  readonly description = 'Puts one map onto another at a position and scale: its channels and Biomes replace the base’s wherever it has a Biome or Tile (or where Mask is on).'
  readonly inputs: readonly GraphInputSpec[] = [
    { id: 'base', label: 'Base', hint: 'Map to place onto', type: MAP_TYPE },
    { id: 'piece', label: 'Piece', hint: 'Map to place', type: MAP_TYPE },
    { id: 'mask', label: 'Mask', hint: 'Piece cells to place', type: { type: 'float', rank: 'field' }, optional: true },
    vec2In('offset', 'Position', [0, 0], { min: -256, max: 256, step: 1 }, 'X, Y in tiles'),
    { id: 'scale', label: 'Scale', hint: 'Piece size ×', type: { type: 'float', rank: 'value' }, default: { kind: 'number', type: 'float', lanes: [1] }, span: { min: 0.25, max: 4, step: 0.05 } },
    boolIn('center', 'Center', true)
  ]
  readonly outputs: readonly GraphOutputSpec[] = [{ id: 'out', label: 'Map', type: MAP_TYPE }]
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
    const ox = Math.round(numIn(io, 'offset', 0, 0)) + (center ? Math.floor((b.width - sw) / 2) : 0)
    const oy = Math.round(numIn(io, 'offset', 0, 1)) + (center ? Math.floor((b.height - sh) / 2) : 0)
    const out = cloneMap(b)
    const size = b.width * b.height
    for (const name of Object.keys(p.channels)) out.channels[name] ??= new Float32Array(size)
    for (let y = 0; y < sh; y++) {
      const ty = oy + y
      if (ty < 0 || ty >= b.height) continue
      const py = Math.min(p.height - 1, Math.floor(y / scale))
      for (let x = 0; x < sw; x++) {
        const tx = ox + x
        if (tx < 0 || tx >= b.width) continue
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
