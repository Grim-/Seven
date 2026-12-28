import type { GraphNodeIO, GraphNodePasses, MapInputSpec, MapOutputSpec, PortType } from '@shared/graphTypes'
import { MapPassesNodeDef } from '@shared/extensions/mapGen/nodes'
import { eachField } from '../io'
import type { Pieces } from 'agent_map_gen'
import { eachPieceCell, gatherPieces } from '../pieces'
import { sameAsIn } from '../polyIn'
import { SHAPE_IN, SHAPE_OUT } from './ShapeOpNodeDef'

/**
 * A node that changes a shape (1 inside, 0 outside, soft between) by its connected pieces across the whole map (Keep
 * Largest, Fill Holes). A subclass says what it does (`does`), which cells its pieces are made of (`inside`), and what a
 * cell becomes given its value and its piece (`cell`). The pieces are gathered a chunk at a time, so it never holds the map.
 */
export abstract class WholeShapeNodeDef extends MapPassesNodeDef {
  readonly group = 'Mask & Shape Ops'
  /** What it does to the shape, in a sentence. */
  abstract readonly does: string
  /** Whether a cell of this value is part of the pieces it looks at. */
  abstract inside(value: number): boolean
  /** What a cell becomes, from its value and the piece it is in (-1: none) among all of `pieces`. */
  abstract cell(value: number, piece: number, pieces: Pieces): number

  readonly inputs: readonly MapInputSpec[] = [SHAPE_IN]
  readonly outputs: readonly MapOutputSpec[] = [SHAPE_OUT]

  get description(): string {
    return `${this.does} Each lane of a number, or each continuous channel of a Map, is changed on its own.`
  }

  outputTypes(inputs: Readonly<Record<string, PortType | null>>): Partial<Record<string, PortType>> {
    return sameAsIn(inputs, 'out')
  }

  readonly passes: GraphNodePasses<GraphNodeIO, Map<string, Pieces>> = {
    gather: (io, read) => gatherPieces(io, read, 'in', (v) => this.inside(v)),
    give: async (io, gathered, read) => {
      const placed = new Map<string, Int32Array>()
      for (const [key, pieces] of gathered) {
        const of = new Int32Array(io.width * io.height).fill(-1)
        await eachPieceCell(io, read, 'in', (v) => this.inside(v), key, pieces, (i, piece) => (of[i] = piece))
        placed.set(key, of)
      }
      const out = eachField(io, io.input('in'), (values, _w, _h, key) => {
        const pieces = gathered.get(key)
        const of = placed.get(key)
        return pieces && of ? values.map((v, i) => this.cell(v, of[i], pieces)) : values
      })
      return out ? { out } : {}
    }
  }
}
