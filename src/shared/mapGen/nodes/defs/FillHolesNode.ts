import { registerMapNode } from '@shared/extensions/mapGen/nodes'
import type { Pieces } from 'agent_map_gen'
import { WholeShapeNodeDef } from '../kinds/WholeShapeNodeDef'

export class FillHolesNode extends WholeShapeNodeDef {
  readonly id = 'shape_fill_holes'
  readonly label = 'Fill Holes'
  readonly order = 163
  readonly does = 'Fills every gap fully enclosed by the shape (0.5 or more counts as inside).'

  /** Its pieces are the gaps. */
  inside(value: number): boolean {
    return !(value >= 0.5)
  }

  /** The shape stays; a gap that never reaches the map's edge is filled. */
  cell(_value: number, piece: number, pieces: Pieces): number {
    return piece < 0 || !pieces.touchesEdge(piece) ? 1 : 0
  }
}

registerMapNode(new FillHolesNode())
