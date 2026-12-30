import { useEffect, useMemo, useRef, useState } from 'react'
import { mapGenMaterialRegistry } from '@shared/extensions/mapGen/materials'
import type { GraphRun } from '@shared/graphTypes'
import type { MapGraph } from '@shared/mapGen/nodes/graph'
import { outputNodeOf } from '@shared/mapGen/nodes/result'
import type { MapTileLook, MapTileReport } from '@shared/mapGen/tileReport'
import { drawnTerrains } from '@shared/mapGen/writeMap'
import { hasBlendTiles, pictureBlendTable } from '@shared/tilesetBlend'
import type { AssetMeta } from '@shared/types'
import { useExtensions } from '../../../lib/useExtensions'
import { noteFailure } from '../../../store/problems'
import { useGeneratorTilesetPicture } from './generatorTileset'
import { TileReporter } from './TileReporter'

/** What a graph's finished map comes to drawn in its tileset's tiles, for the graph checks. */
export interface MapTileFacts extends MapTileReport {
  look: MapTileLook
  /** The tileset picture it was drawn with. */
  picture: AssetMeta | null
}

/**
 * The tile facts of a graph's latest result, worked out in a worker once per result (and when its terrains or tileset
 * change), never for a node moved or folded. The last facts stay until the next are ready; null with no finished map.
 */
export function useMapTileFacts(graph: MapGraph, run: GraphRun | null): MapTileFacts | null {
  const output = outputNodeOf(graph)
  const given = output ? run?.nodes.get(output.id)?.outputs.map : undefined
  const map = given?.kind === 'map' ? given.map : null
  const chosen = output?.params.terrains as Record<string, string> | undefined
  const goBetween = output?.params.goBetween === true
  const materials = useExtensions(mapGenMaterialRegistry)
  const picture = useGeneratorTilesetPicture(graph)
  const atlas = picture?.atlas
  const look = useMemo<MapTileLook>(() => ({ terrainOf: drawnTerrains(materials, atlas, chosen), goBetween }), [materials, atlas, chosen, goBetween])
  const [facts, setFacts] = useState<MapTileFacts | null>(null)
  const reporter = useRef<TileReporter | null>(null)

  useEffect(
    () => () => {
      reporter.current?.dispose()
      reporter.current = null
    },
    []
  )

  useEffect(() => {
    if (!map) {
      setFacts(null)
      return
    }
    let current = true
    reporter.current ??= new TileReporter()
    reporter.current.report({
      map,
      look,
      table: atlas?.blend && hasBlendTiles(atlas.blend) ? pictureBlendTable(atlas) : null,
      done: (report) => {
        if (current) setFacts({ ...report, look, picture })
      },
      failed: noteFailure('maps', 'Could not check the map’s tiles')
    })
    return () => {
      current = false
    }
  }, [map, look, atlas, picture])

  return facts
}
