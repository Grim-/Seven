import { createContext, useContext, useMemo } from 'react'
import { MapCells } from '@shared/game/cells/MapCells'
import type { MapCell } from '@shared/game/geography'
import { chunkCountInView, chunksInView, chunksSpan } from '@shared/mapLayers/chunk'
import { spaceArea, type MapSpace } from '@shared/maps'
import { useViewArea } from '../../space/viewZoom'

/** The most chunks on screen at once that a view reads and draws cells for; further out it shows the ground alone. */
export const CellReach = createContext(Number.POSITIVE_INFINITY)

const NO_CELLS: readonly MapCell[] = []

/** A space's cells in the chunks on screen (and one round them), for drawing; every cell when not in a view, none past `CellReach`. */
export function useCellsInView(map: MapSpace): readonly MapCell[] {
  const reader = MapCells.of(map)
  const view = useViewArea()
  const reach = useContext(CellReach)
  const tooFar = chunkCountInView(spaceArea(map), map.tile, view) > reach
  const seen = tooFar ? [] : chunksInView(spaceArea(map), map.tile, view)
  const keys = seen.map((c) => c.key).join(' ')
  const inView = view !== null
  return useMemo(() => {
    if (tooFar) return NO_CELLS
    if (!inView) return reader.all()
    const span = chunksSpan(seen, map.tile)
    return span ? reader.inArea(span) : NO_CELLS
  }, [reader, keys, inView, tooFar])
}
