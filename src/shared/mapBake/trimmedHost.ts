import { findLayer, type MapData, type MapLayer } from '../maps'
import { findMapLayerType, mapLayerType } from '../mapLayers/registry'
import type { TilesKept } from '../mapLayers/tilesKept'
import type { BakeHost } from './runner'

/**
 * `host` reading a map's layers with only what `keep` keeps in them, for a result that takes away some of what is there:
 * its edge can cut through a chunk. `was` is the map's outline as `host` keeps it. Only the chunks asked for are read.
 */
export function trimmedHost(host: BakeHost, was: MapData, keep: TilesKept): BakeHost {
  return {
    hold: async (layer, keys) => host.hold?.(layer, keys),
    release: () => host.release?.(),
    kept: (layer) => host.kept(layer),
    save: (edit) => host.save(edit),
    read(id, keys) {
      const chunks = host.read(id, keys)
      const layer = findLayer(was.layers, id)
      const stored = layer && findMapLayerType(layer.kind)?.stored
      if (!layer || !stored) return chunks
      const joined = stored.join(layer as unknown as Record<string, unknown>, chunks) as unknown as MapLayer
      return stored.split(mapLayerType(joined).trimmed(joined, keep) as unknown as Record<string, unknown>).chunks
    }
  }
}
