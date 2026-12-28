import type { MapGraph } from '@shared/mapGraphs'
import type { MapData, Tileset } from '@shared/maps'
import { outputNodeOf } from '@shared/mapGen/nodes/result'
import { terrainTilesetFor } from '@shared/mapGen/writeMap'
import { engine } from '../../../lib/ipc'
import { useApp } from '../../../store/app'
import { useData } from '../../../store/data'
import type { GeneratedGraph } from '../MapGeneratorSlateBody'
import type { GeneratedMap } from '../tools/MapStudioTool'

/** The tileset what `graph` made draws with on `map`: its Map Output's tileset, else the default one, made ready first. */
export async function graphTileset(map: MapData, graph: MapGraph | undefined): Promise<Tileset | undefined> {
  const picked = (graph && (outputNodeOf(graph)?.params.tilesetAssetId as string | undefined)) || null
  const overrideAssetId = picked ?? useApp.getState().settings?.defaultTilesetAssetId ?? null
  const bundled = await engine('maps.ensureDefaultTileset', { overrideAssetId })
  if (bundled) useData.getState().onAsset(bundled.asset.id, bundled.asset)
  return terrainTilesetFor(map, bundled)
}

/** What the generator handed over, ready to run on `map`: its graph, the tileset it paints with, and its name. */
export async function generatedFor(map: MapData, { graph }: GeneratedGraph): Promise<GeneratedMap> {
  const tileset = await graphTileset(map, graph)
  return { graph, ...(tileset ? { tileset } : {}), label: graph.name || 'Generated map' }
}
