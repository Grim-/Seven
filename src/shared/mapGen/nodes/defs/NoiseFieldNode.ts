import { octavesNoise } from 'agent_map_gen/Noise.js'
import { numberValue, type GraphInputSpec, type GraphNodeIO, type GraphNodeLook, type GraphNodeResult, type GraphOutputSpec } from '@shared/graphTypes'
import { MapNodeDef, registerMapNode } from '@shared/extensions/mapGen/nodes'
import { MAP_INPUT, RANGE_HINT, SIZE_INPUT, fieldValue, intPickIn, pickIn, sizeIn } from '../io'

export class NoiseFieldNode extends MapNodeDef {
  readonly id = 'noise_mask'
  readonly label = 'Noise Field'
  readonly group = 'Generators'
  readonly order = 40
  readonly seeded = true
  readonly description = 'Multi-octave procedural noise: smooth 0–1 per cell. Cut it into a shape with Step or Select Range; flip it with Invert.'
  readonly inputs: readonly GraphInputSpec[] = [
    MAP_INPUT,
    SIZE_INPUT,
    { id: 'scale', label: 'Scale', hint: RANGE_HINT, section: 'Noise', type: { type: 'vec2', rank: 'value' }, default: numberValue('vec2', [0.05, 0.12]), span: { min: 0.01, max: 0.4, step: 0.005 } },
    { id: 'octaves', label: 'Octaves', section: 'Noise', type: { type: 'int', rank: 'value' }, default: numberValue('int', [3]), span: { min: 1, max: 6, step: 1 } },
    { id: 'roughness', label: 'Roughness', hint: RANGE_HINT, section: 'Noise', type: { type: 'vec2', rank: 'value' }, default: numberValue('vec2', [0.4, 0.65]), span: { min: 0.1, max: 0.9, step: 0.05 } }
  ]
  readonly outputs: readonly GraphOutputSpec[] = [{ id: 'noise', label: 'Noise', hint: 'Smooth noise, 0–1 per cell.', type: { type: 'float', rank: 'field' } }]
  readonly look: GraphNodeLook = { picture: 'noise' }

  evaluate(io: GraphNodeIO): GraphNodeResult {
    const { width: w, height: h } = sizeIn(io)
    const scale = pickIn(io, 'scale', 0.08)
    const octaves = Math.max(1, intPickIn(io, 'octaves', 3))
    const roughness = pickIn(io, 'roughness', 0.5)
    const noise = new Float32Array(w * h)
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) noise[y * w + x] = octavesNoise(io.seed + 1301, x, y, octaves, scale, roughness)
    return { noise: fieldValue(w, h, noise) }
  }
}

registerMapNode(new NoiseFieldNode())
