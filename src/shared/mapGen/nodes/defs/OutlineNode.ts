import { morphField } from 'agent_map_gen'
import { registerMapNode } from '@shared/extensions/mapGen/nodes'
import { ShapeOpNodeDef } from '../kinds/ShapeOpNodeDef'

export class OutlineNode extends ShapeOpNodeDef {
  readonly id = 'shape_outline'
  readonly label = 'Outline'
  readonly order = 162
  readonly does = 'Keeps only the rim of a shape, Radius tiles wide.'
  readonly hasRadius = true

  run(v: Float32Array, w: number, h: number, r: number): Float32Array {
    const inner = morphField(v, w, h, r, false)
    return v.map((x, i) => Math.max(0, x - inner[i]))
  }
}

registerMapNode(new OutlineNode())
