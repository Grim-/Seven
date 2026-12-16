import { morphField } from 'agent_map_gen'
import { registerMapNode } from '@shared/extensions/mapGen/nodes'
import { ShapeOpNodeDef } from '../kinds/ShapeOpNodeDef'

export class ShrinkNode extends ShapeOpNodeDef {
  readonly id = 'shape_shrink'
  readonly label = 'Shrink'
  readonly order = 161
  readonly does = 'Pulls a shape inward by Radius tiles.'
  readonly hasRadius = true

  run(v: Float32Array, w: number, h: number, r: number): Float32Array {
    return morphField(v, w, h, r, false)
  }
}

registerMapNode(new ShrinkNode())
