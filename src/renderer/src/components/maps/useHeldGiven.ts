import { useMemo, useRef, useSyncExternalStore } from 'react'
import type { GivenMap } from '@shared/graphTypes'
import { layerAreas, type HeldMap, type SpaceArea } from '@shared/mapLayers'
import { tileAt } from '@shared/mapLayers/tileGrid'
import { tileLayersIn } from '@shared/mapLayers/tileLayers'
import { findLayer, type MapData, type MapLayerData } from '@shared/maps'
import { readMadeWindow } from '@shared/mapGen/storedMap'
import { readOrSynthesizeMapWindow } from '@shared/mapGen/mapFromTiles'
import { useData } from '../../store/data'

const HOLD = 'made-given'

/** The land worked on, for what runs a graph on it: the map layer, and its draft's map loaded an area at a time. */
export interface GivenSource {
  held: HeldMap
  layer: MapLayerData | null
  /** The latest map with these areas in, kept loaded (under `name`) until `release`. */
  hold(areas: readonly SpaceArea[], name: string): Promise<MapData>
  release(name: string): void
  /** Calls `changed` after each finished change to the map (`HeldDraft.listenEdits`). */
  listenEdits(changed: () => void): () => void
}

/**
 * What a graph that changes a map is given from the complete map `layer` in a held draft, made again as finished edits
 * change that land: covers the entire
 * `layer.area` (every chunk — generated, stamped, expanded, negative, or painted), reading exact stored `made`
 * channels where available and synthesizing from ground tiles everywhere else.
 */
export function useHeldGiven(source: GivenSource): GivenMap | undefined {
  const { held, layer, listenEdits } = source
  const hands = useRef(source)
  hands.current = source
  const reads = useRef(0)
  const assetById = useData((s) => s.assetById)
  const assetRef = useRef(assetById)
  assetRef.current = assetById
  const id = layer?.id ?? null
  const area = layer?.area ?? null
  const groundId = layer ? (tileLayersIn(layer.layers)[0]?.id ?? null) : null
  const revision = useSyncExternalStore(listenEdits, () => (id ? held.revision(id) : 0) + (groundId ? held.revision(groundId) : 0))
  return useMemo(() => {
    if (!id || !area || area.columns < 1 || area.rows < 1) return undefined
    const read = async (subArea: Parameters<GivenMap['reader']['read']>[0]) => {
      const name = `${HOLD}:${++reads.current}`
      const mapArea = {
        column: area.column + subArea.column,
        row: area.row + subArea.row,
        columns: subArea.columns,
        rows: subArea.rows
      }
      try {
        const holdAreas = [
          ...layerAreas(held.outline, id, mapArea),
          ...(groundId ? layerAreas(held.outline, groundId, mapArea) : [])
        ]
        const map = await hands.current.hold(holdAreas, name)
        const found = findLayer(map.layers, id)
        if (!found || found.kind !== 'map') throw new Error(`${layer?.name ?? 'The map'} can’t be read there.`)
        const madeWin = found.made ? readMadeWindow(found.made, mapArea.column, mapArea.row, mapArea.columns, mapArea.rows) : null
        const ground = tileLayersIn(found.layers)[0]
        const synthesized = readOrSynthesizeMapWindow(
          mapArea,
          madeWin,
          (c, r) => (ground ? tileAt(ground, c, r) : 0),
          map.tilesets,
          (img) => assetRef.current.get(img)?.atlas
        )
        return { kind: 'map' as const, map: synthesized }
      } finally {
        hands.current.release(name)
      }
    }
    return {
      reader: { read, key: `${id}:${area.column},${area.row},${area.columns}x${area.rows}:${revision}` },
      width: area.columns,
      height: area.rows
    }
  }, [id, area?.column, area?.row, area?.columns, area?.rows, groundId, revision, held, layer?.name])
}
