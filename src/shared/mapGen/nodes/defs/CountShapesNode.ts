import { compOver, numberValue, type GraphNodeIO, type GraphNodePasses, type MapInputSpec, type MapOutputSpec } from '@shared/graphTypes'
import { MapPassesNodeDef, registerMapNode } from '@shared/extensions/mapGen/nodes'
import { passChunks } from '../passes'
import { IntPort, regionsPort } from '../ports'

export class CountShapesNode extends MapPassesNodeDef {
  readonly id = 'count_shapes'
  readonly label = 'Count Regions'
  readonly group = 'Select & Analyze'
  readonly order = 244
  readonly description = 'Counts how many distinct non-zero region IDs appear in a grid (rooms, corridors, plates, landmarks).'
  readonly inputs: readonly MapInputSpec[] = [regionsPort()]
  readonly outputs: readonly MapOutputSpec[] = [new IntPort('count', 'Count')]

  /** Counts the region IDs over the whole map, read a chunk at a time. */
  readonly passes: GraphNodePasses<GraphNodeIO, number | null> = {
    gather: async (io, read) => {
      const seen = new Set<number>()
      let any = false
      for (const area of passChunks(io.extent.width, io.extent.height)) {
        const shapes = (await read(area)).input('shapes')
        const lane = shapes?.kind === 'number' ? shapes.lanes[0] : undefined
        if (lane === undefined) continue
        any = true
        for (const v of compOver(lane, area.columns, area.rows)) {
          const id = Math.round(v)
          if (id > 0) seen.add(id)
        }
      }
      return any ? seen.size : null
    },
    give: (_io, count) => (count === null ? {} : { count: numberValue('int', [count]) })
  }
}

registerMapNode(new CountShapesNode())
