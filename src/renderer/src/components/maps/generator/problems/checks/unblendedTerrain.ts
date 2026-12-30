import { outputNodeOf } from '@shared/mapGen/nodes/result'
import { registerMapGenGraphCheck } from '../registry'

/** Terrains that meet on the finished map where the tileset has no blend for them and no go-between was drawn (a sheet with no blend tiles is `no-blend-data`). */
registerMapGenGraphCheck({
  id: 'unblended-terrain',
  order: 40,
  check: (graph, _run, _nodes, tiles) => {
    if (!tiles) return []
    const nodeId = outputNodeOf(graph)?.id
    const why = tiles.look.goBetween ? 'the tileset blends no terrain with both' : 'Go-between terrain is off on Map Output'
    return tiles.unblended.map((p) => ({
      key: `unblended:${p.a}+${p.b}`,
      severity: 'warning' as const,
      message: `${p.a} meets ${p.b} with no blend in the tileset on ${p.count} tile${p.count === 1 ? '' : 's'} (first at ${p.at.x}, ${p.at.y}): ${why}.`,
      ...(nodeId ? { nodeId } : {})
    }))
  }
})
