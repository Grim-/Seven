import { morphField } from 'agent_map_gen'
import { registerMapNode } from '@shared/extensions/mapGen/nodes'
import { ShapeOpNodeDef } from '../kinds/ShapeOpNodeDef'

export class GrowNode extends ShapeOpNodeDef {
  readonly id = 'shape_grow'
  readonly label = 'Grow'
  readonly order = 160
  readonly does = 'Spreads a shape outward by Radius tiles.'
  readonly hasRadius = true

  run(v: Float32Array, w: number, h: number, r: number): Float32Array {
    return morphField(v, w, h, r, true)
  }
}

registerMapNode(new GrowNode())
