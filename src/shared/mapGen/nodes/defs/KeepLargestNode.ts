import { regionsOf } from 'agent_map_gen/LandShape.js'
import { binaryOf } from 'agent_map_gen'
import { registerMapNode } from '@shared/extensions/mapGen/nodes'
import { ShapeOpNodeDef } from '../kinds/ShapeOpNodeDef'

export class KeepLargestNode extends ShapeOpNodeDef {
  readonly id = 'shape_keep_largest'
  readonly label = 'Keep Largest'
  readonly order = 164
  readonly does = 'Keeps only the biggest connected piece of the shape (0.5 or more counts as inside).'

  run(v: Float32Array, w: number, h: number): Float32Array {
    const largest = regionsOf(binaryOf(v), w, h).sort((a, b) => b.length - a.length)[0]
    const out = new Float32Array(w * h)
    for (const idx of largest ?? []) out[idx] = v[idx]
    return out
  }
}

registerMapNode(new KeepLargestNode())
