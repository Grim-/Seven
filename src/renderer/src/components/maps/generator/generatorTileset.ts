import { useMemo } from 'react'
import type { MapGraph } from '@shared/mapGen/nodes/graph'
import { outputNodeOf } from '@shared/mapGen/nodes/result'
import type { AssetMeta } from '@shared/types'
import { useApp } from '../../../store/app'
import { useData } from '../../../store/data'

/** The picture `graph` picks on Map Output, else the default tileset setting's. */
const chosenPictureId = (graph: MapGraph, defaultId: string | null | undefined) => (outputNodeOf(graph)?.params.tilesetAssetId as string | undefined) || defaultId

const pictureOf = (chosen: string | null | undefined, { assetById, assets }: Pick<ReturnType<typeof useData.getState>, 'assetById' | 'assets'>): AssetMeta | null =>
  (chosen ? assetById.get(chosen) : undefined) ?? assets.find((a) => a.atlas?.bundledSheet) ?? null

/**
 * The tileset picture a graph's map is drawn with, outside any open map: Map Output's own tileset, else the default
 * tileset setting, else the bundled sheet's picture (the one its data marks as bundled). Null when none is in Seven's files.
 */
export function generatorTilesetPicture(graph: MapGraph): AssetMeta | null {
  return pictureOf(chosenPictureId(graph, useApp.getState().settings?.defaultTilesetAssetId), useData.getState())
}

/** `generatorTilesetPicture`, followed as the graph, the setting and Seven's files change. */
export function useGeneratorTilesetPicture(graph: MapGraph): AssetMeta | null {
  const chosen = chosenPictureId(graph, useApp((s) => s.settings?.defaultTilesetAssetId))
  const assetById = useData((s) => s.assetById)
  const assets = useData((s) => s.assets)
  return useMemo(() => pictureOf(chosen, { assetById, assets }), [chosen, assetById, assets])
}
