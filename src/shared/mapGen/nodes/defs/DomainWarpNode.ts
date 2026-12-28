import { octavesNoise } from 'agent_map_gen/Noise.js'
import { compOver, type GraphNodeIO, type GraphNodePasses, type MapInputSpec, type MapOutputSpec, type PortType } from '@shared/graphTypes'
import { MapPassesNodeDef, registerMapNode } from '@shared/extensions/mapGen/nodes'
import { intPickIn, pickIn } from '../io'
import { pickedCells } from '../passes'
import { POLY_IN, sameAsIn } from '../polyIn'
import { IntPort, PolyPort, RangePort, Vec2Port } from '../ports'

export class DomainWarpNode extends MapPassesNodeDef {
  readonly id = 'domain_warp'
  readonly label = 'Domain Warp'
  readonly group = 'Mask & Shape Ops'
  readonly order = 165
  readonly seeded = true
  readonly description =
    'Pushes every cell sideways, by noise or by your own Warp, for organic shapes. A Map moves whole: channels, tiles, biomes and shapes go together.'
  readonly inputs: readonly MapInputSpec[] = [
    POLY_IN,
    new Vec2Port('warp', 'Warp', { hint: 'Offset per cell, in tiles', optional: true, span: { min: -64, max: 64, step: 0.5 } }),
    new RangePort('strength', 'Warp Strength', { default: [3, 8], span: { min: 0.5, max: 24, step: 0.5 } }),
    new RangePort('scale', 'Noise Scale', { default: [0.05, 0.1], span: { min: 0.01, max: 0.3, step: 0.005 } }),
    new IntPort('octaves', 'Octaves', { default: 3, span: { min: 1, max: 5, step: 1 } })
  ]
  readonly outputs: readonly MapOutputSpec[] = [new PolyPort('out', 'Warped', { hint: 'The same type as wired in, swirled.' })]

  outputTypes(inputs: Readonly<Record<string, PortType | null>>): Partial<Record<string, PortType>> {
    return sameAsIn(inputs, 'out')
  }

  /** Each cell takes the one it is pushed from, wherever that is: by its strongest Warp Strength, or anywhere when its own Warp is wired. Only the chunks it takes from are read. */
  readonly passes: GraphNodePasses<GraphNodeIO, null> = {
    gather: async () => null,
    give: async (io, _gathered, read) => {
      const out = await pickedCells(io, read, 'in', this.samples(io))
      return out ? { out } : {}
    }
  }

  /** The map cell each cell of the part takes (row by row over the map), kept on the map. */
  private samples(io: GraphNodeIO): Int32Array {
    const strength = pickIn(io, 'strength', 5)
    const scale = pickIn(io, 'scale', 0.07)
    const octaves = Math.max(1, intPickIn(io, 'octaves', 3))
    const { width: w, height: h } = io.extent
    const warp = io.input('warp')
    const lanes = warp?.kind === 'number' ? warp.lanes : null
    const wx = lanes ? compOver(lanes[0], io.width, io.height) : null
    const wy = lanes ? compOver(lanes[1] ?? lanes[0], io.width, io.height) : null
    const samples = new Int32Array(io.width * io.height)
    for (let y = 0; y < io.height; y++) {
      for (let x = 0; x < io.width; x++) {
        const i = y * io.width + x
        const gx = io.column + x
        const gy = io.row + y
        const dx = wx ? wx[i] : (octavesNoise(io.seed + 8111, gx, gy, octaves, scale, 0.5) - 0.5) * 2 * strength
        const dy = wy ? wy[i] : (octavesNoise(io.seed + 9973, gx + 37, gy + 71, octaves, scale, 0.5) - 0.5) * 2 * strength
        samples[i] = Math.max(0, Math.min(h - 1, Math.round(gy + dy))) * w + Math.max(0, Math.min(w - 1, Math.round(gx + dx)))
      }
    }
    return samples
  }
}

registerMapNode(new DomainWarpNode())
