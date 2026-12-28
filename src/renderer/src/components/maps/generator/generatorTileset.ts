import type { MapGraph } from '@shared/mapGen/nodes/graph'
import { outputNodeOf } from '@shared/mapGen/nodes/result'
import type { AssetMeta } from '@shared/types'
import { useApp } from '../../../store/app'
import { useData } from '../../../store/data'

/**
 * The tileset picture a graph's map is drawn with, outside any open map: Map Output's own tileset, else the default
 * tileset setting, else the bundled sheet's picture (the one its data marks as bundled). Null when none is in Seven's files.
 */
export function generatorTilesetPicture(graph: MapGraph): AssetMeta | null {
  const { assetById, assets } = useData.getState()
  const chosen = (outputNodeOf(graph)?.params.tilesetAssetId as string | undefined) || useApp.getState().settings?.defaultTilesetAssetId
  return (chosen ? assetById.get(chosen) : undefined) ?? assets.find((a) => a.atlas?.bundledSheet) ?? null
}
