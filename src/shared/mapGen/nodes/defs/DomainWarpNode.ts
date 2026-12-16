import { octavesNoise } from 'agent_map_gen/Noise.js'
import { compOver, numberValue, rederiveTiles, resampleMap, type GraphInputSpec, type GraphNodeIO, type GraphNodeResult, type GraphOutputSpec, type PortType } from '@shared/graphTypes'
import { MapNodeDef, registerMapNode } from '@shared/extensions/mapGen/nodes'
import { RANGE_HINT, eachField, intPickIn, pickIn, vec2In } from '../io'
import { POLY, POLY_IN, sameAsIn } from '../polyIn'

export class DomainWarpNode extends MapNodeDef {
  readonly id = 'domain_warp'
  readonly label = 'Domain Warp'
  readonly group = 'Modifiers'
  readonly order = 165
  readonly seeded = true
  readonly description =
    'Pushes every cell sideways, by noise or by your own Warp, for organic shapes. A Map moves whole: channels, tiles, biomes and shapes go together.'
  readonly inputs: readonly GraphInputSpec[] = [
    POLY_IN,
    { id: 'warp', label: 'Warp', hint: 'Offset per cell, in tiles', type: { type: 'vec2', rank: 'any' }, optional: true },
    vec2In('strength', 'Warp Strength', [3, 8], { min: 0.5, max: 24, step: 0.5 }, RANGE_HINT),
    vec2In('scale', 'Noise Scale', [0.05, 0.1], { min: 0.01, max: 0.3, step: 0.005 }, RANGE_HINT),
    { id: 'octaves', label: 'Octaves', type: { type: 'int', rank: 'value' }, default: numberValue('int', [3]), span: { min: 1, max: 5, step: 1 } }
  ]
  readonly outputs: readonly GraphOutputSpec[] = [{ id: 'out', label: 'Warped', hint: 'The same type as wired in, swirled.', type: POLY }]

  outputTypes(inputs: Readonly<Record<string, PortType | null>>): Partial<Record<string, PortType>> {
    return sameAsIn(inputs, 'out')
  }

  evaluate(io: GraphNodeIO): GraphNodeResult {
    const strength = pickIn(io, 'strength', 5)
    const scale = pickIn(io, 'scale', 0.07)
    const octaves = Math.max(1, intPickIn(io, 'octaves', 3))
    const warp = io.input('warp')
    const lanes = warp?.kind === 'number' ? warp.lanes : null
    const samplesFor = (w: number, h: number): Int32Array => {
      const wx = lanes ? compOver(lanes[0], w, h) : null
      const wy = lanes ? compOver(lanes[1] ?? lanes[0], w, h) : null
      const samples = new Int32Array(w * h)
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const i = y * w + x
          const dx = wx ? wx[i] : (octavesNoise(io.seed + 8111, x, y, octaves, scale, 0.5) - 0.5) * 2 * strength
          const dy = wy ? wy[i] : (octavesNoise(io.seed + 9973, x + 37, y + 71, octaves, scale, 0.5) - 0.5) * 2 * strength
          samples[i] = Math.max(0, Math.min(h - 1, Math.round(y + dy))) * w + Math.max(0, Math.min(w - 1, Math.round(x + dx)))
        }
      }
      return samples
    }
    const src = io.input('in')
    if (src?.kind === 'map') {
      const samples = samplesFor(src.map.width, src.map.height)
      return { out: { kind: 'map', map: rederiveTiles(resampleMap(src.map, samples)) } }
    }
    const out = eachField(io, src, (values, w, h) => {
      const samples = samplesFor(w, h)
      return Float32Array.from(samples, (s) => values[s])
    })
    return out ? { out } : {}
  }
}

registerMapNode(new DomainWarpNode())
