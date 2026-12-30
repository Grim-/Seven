import { mapGenMaterialRegistry, unlinkedMaterials } from '@shared/extensions/mapGen/materials'
import { outputNodeOf } from '@shared/mapGen/nodes/result'
import { registerMapGenGraphCheck } from '../registry'

/** Materials on the finished map that the tileset links to no terrain and Map Output picks none for. The map is still made. */
registerMapGenGraphCheck({
  id: 'unlinked-materials',
  order: 35,
  check: (graph, _run, _nodes, tiles) => {
    if (!tiles) return []
    const nodeId = outputNodeOf(graph)?.id
    const tileset = tiles.picture?.name ?? 'The tileset'
    return unlinkedMaterials(mapGenMaterialRegistry.list(), tiles.codes, tiles.look.terrainOf).map((m) => ({
      key: `unlinked:${m.id}`,
      severity: 'warning' as const,
      message: `${tileset} has no terrain for ${m.label}: its tiles are drawn as the map edge. Pick one on Map Output.`,
      ...(nodeId ? { nodeId } : {})
    }))
  }
})
