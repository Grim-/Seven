import { octavesNoise } from 'agent_map_gen/Noise.js'
import type { ExtensionParamField } from '@shared/extensions/paramSchema'
import type { GraphNodeIO, GraphNodeLook, GraphNodeResult, MapInputSpec, MapOutputSpec } from '@shared/graphTypes'
import { MapNodeDef, registerMapNode } from '@shared/extensions/mapGen/nodes'
import { billowNoise, ridgedNoise, warpedNoise } from '../../noiseOps'
import { SIZE_INPUT, placedUnlessSized, fieldValue, intPickIn, numIn, pickIn, sizeIn } from '../io'
import { FloatPort, IntPort, RangePort } from '../ports'

export class NoiseFieldNode extends MapNodeDef {
  readonly id = 'noise_mask'
  readonly label = 'Noise Field'
  readonly group = 'Fields & Noise'
  readonly order = 40
  readonly seeded = true
  readonly description =
    'Multi-octave procedural noise (Perlin, Ridged, Billow, or Domain-Warped): smooth 0–1 per cell. Cut it into a shape with Step or Select Range; flip it with Invert.'
  readonly inputs: readonly MapInputSpec[] = [
    new RangePort('scale', 'Scale', { section: 'Noise', default: [0.05, 0.12], span: { min: 0.01, max: 0.4, step: 0.005 } }),
    new IntPort('octaves', 'Octaves', { section: 'Noise', default: 3, span: { min: 1, max: 6, step: 1 } }),
    new RangePort('roughness', 'Roughness', { section: 'Noise', default: [0.4, 0.65], span: { min: 0.1, max: 0.9, step: 0.05 } }),
    new FloatPort('warpStrength', 'Warp Strength', { section: 'Noise', default: 0.35, span: { min: 0, max: 2, step: 0.05 }, hint: 'Used in Warped mode.' }),
    SIZE_INPUT
  ]
  readonly params: readonly ExtensionParamField[] = [
    {
      kind: 'choice',
      id: 'mode',
      label: 'Noise Mode',
      default: 'perlin',
      group: 'Noise',
      options: [
        { value: 'perlin', label: 'Perlin (fBm)' },
        { value: 'ridged', label: 'Ridged (Mountain Spines)' },
        { value: 'billow', label: 'Billow (Rolling / Clouds)' },
        { value: 'warped', label: 'Domain-Warped' }
      ]
    }
  ]
  readonly placed = placedUnlessSized
  readonly outputs: readonly MapOutputSpec[] = [new FloatPort('noise', 'Noise', { hint: 'Procedural noise, 0–1 per cell.' })]
  readonly look: GraphNodeLook = { picture: 'noise' }

  evaluate(io: GraphNodeIO): GraphNodeResult {
    const { column, row, width: w, height: h } = sizeIn(io)
    const scale = pickIn(io, 'scale', 0.08)
    const octaves = Math.max(1, intPickIn(io, 'octaves', 3))
    const roughness = pickIn(io, 'roughness', 0.5)
    const mode = String(io.param('mode') ?? 'perlin')
    const warpStrength = numIn(io, 'warpStrength', 0.35)
    const noise = new Float32Array(w * h)

    if (mode === 'ridged') {
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) noise[y * w + x] = ridgedNoise(io.seed + 1301, column + x, row + y, octaves, scale, roughness)
    } else if (mode === 'billow') {
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) noise[y * w + x] = billowNoise(io.seed + 1301, column + x, row + y, octaves, scale, roughness)
    } else if (mode === 'warped') {
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) noise[y * w + x] = warpedNoise(io.seed + 1301, column + x, row + y, octaves, scale, roughness, warpStrength)
    } else {
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) noise[y * w + x] = octavesNoise(io.seed + 1301, column + x, row + y, octaves, scale, roughness)
    }
    return { noise: fieldValue(w, h, noise) }
  }
}

registerMapNode(new NoiseFieldNode())
