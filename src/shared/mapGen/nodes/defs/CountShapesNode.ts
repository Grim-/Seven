import { numberValue, type MapInputSpec, type GraphNodeIO, type GraphNodeResult, type MapOutputSpec } from '@shared/graphTypes'
import { MapNodeDef, registerMapNode } from '@shared/extensions/mapGen/nodes'
import { gridIn } from '../io'
import { FloatPort, IntPort } from '../ports'

export class CountShapesNode extends MapNodeDef {
  readonly id = 'count_shapes'
  readonly label = 'Count Regions'
  readonly group = 'Select & Analyze'
  readonly order = 244
  readonly description = 'Counts how many distinct non-zero region IDs appear in a grid (rooms, corridors, plates, landmarks).'
  readonly inputs: readonly MapInputSpec[] = [new FloatPort('shapes', 'Regions', { hint: 'ID grid (0 = empty, non-zero = region ID).' })]
  readonly outputs: readonly MapOutputSpec[] = [new IntPort('count', 'Count')]

  evaluate(io: GraphNodeIO): GraphNodeResult {
    const grid = gridIn(io, 'shapes', io.width, io.height)
    if (!grid) return {}
    const seen = new Set<number>()
    for (let i = 0; i < grid.length; i++) {
      const id = Math.round(grid[i])
      if (id > 0) seen.add(id)
    }
    return { count: numberValue('int', [seen.size]) }
  }
}

registerMapNode(new CountShapesNode())
