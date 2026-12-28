import { outputNodeOf } from '@shared/mapGen/nodes/result'
import { hasBlendTiles } from '@shared/tilesetBlend'
import { registerMapGenGraphCheck } from '../registry'
import { generatorTilesetPicture } from '../../generatorTileset'

/** The tileset picture has no blend tiles: its map is plain ground (each terrain one tile, no blending), or empty with no terrains at all. */
registerMapGenGraphCheck({
  id: 'no-blend-data',
  order: 30,
  check: (graph) => {
    const picture = generatorTilesetPicture(graph)
    const blend = picture?.atlas?.blend
    if (!picture || (blend && hasBlendTiles(blend))) return []
    const nodeId = outputNodeOf(graph)?.id
    const message = blend
      ? `${picture.name} has no blend tiles: terrains are drawn one tile each, with no blending. Load .tsx in its picture editor to add them.`
      : `${picture.name} has no blend data: no terrains to draw the map with. Load .tsx in its picture editor to add them.`
    return [{ key: 'no-blend-data', severity: 'warning' as const, message, ...(nodeId ? { nodeId } : {}) }]
  }
})
