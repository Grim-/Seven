import { useMemo } from 'react'
import { MapCells } from '@shared/game/cells/MapCells'
import type { MapCell } from '@shared/game/geography'
import { chunksInView, chunksSpan } from '@shared/mapLayers/chunk'
import { spaceArea, type MapSpace } from '@shared/maps'
import { useViewArea } from '../../space/viewZoom'

/** A space's cells in the chunks on screen (and one round them), for drawing; every cell when not in a view. */
export function useCellsInView(map: MapSpace): readonly MapCell[] {
  const reader = MapCells.of(map)
  const view = useViewArea()
  const seen = chunksInView(spaceArea(map), map.tile, view)
  const keys = seen.map((c) => c.key).join(' ')
  const inView = view !== null
  return useMemo(() => {
    if (!inView) return reader.all()
    const span = chunksSpan(seen, map.tile)
    return span ? reader.inArea(span) : []
  }, [reader, keys, inView])
}
