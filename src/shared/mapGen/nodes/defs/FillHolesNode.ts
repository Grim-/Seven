import { fillEnclosed } from 'agent_map_gen/LandShape.js'
import { binaryOf, fieldFromBinary } from 'agent_map_gen'
import { registerMapNode } from '@shared/extensions/mapGen/nodes'
import { ShapeOpNodeDef } from '../kinds/ShapeOpNodeDef'

export class FillHolesNode extends ShapeOpNodeDef {
  readonly id = 'shape_fill_holes'
  readonly label = 'Fill Holes'
  readonly order = 163
  readonly does = 'Fills every gap fully enclosed by the shape (0.5 or more counts as inside).'

  run(v: Float32Array, w: number, h: number): Float32Array {
    const mask = binaryOf(v)
    fillEnclosed({ mask, width: w, height: h })
    return fieldFromBinary(mask)
  }
}

registerMapNode(new FillHolesNode())
