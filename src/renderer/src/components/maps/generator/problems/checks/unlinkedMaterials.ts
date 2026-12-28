import { mapGraphResult, outputNodeOf } from '@shared/mapGen/nodes/result'
import { graphResultTiles } from '@shared/mapGen/writeMap'
import { registerMapGenGraphCheck } from '../registry'
import { generatorTilesetPicture } from '../../generatorTileset'

/** Materials on the finished map that the tileset links to no terrain and Map Output picks none for. The map is still made. */
registerMapGenGraphCheck({
  id: 'unlinked-materials',
  order: 35,
  check: (graph, run) => {
    const result = run && mapGraphResult(graph, run)
    if (!result) return []
    const picture = generatorTilesetPicture(graph)
    const nodeId = outputNodeOf(graph)?.id
    const tileset = picture?.name ?? 'The tileset'
    return graphResultTiles(result, picture?.atlas).unlinked.map((m) => ({
      key: `unlinked:${m.id}`,
      severity: 'warning' as const,
      message: `${tileset} has no terrain for ${m.label}: its tiles are drawn as the map edge. Pick one on Map Output.`,
      ...(nodeId ? { nodeId } : {})
    }))
  }
})
