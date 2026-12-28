import { useMemo } from 'react'
import type { Bounds } from '@shared/shapes'
import { MapCells } from '@shared/game/cells/MapCells'
import { mapSpace } from '@shared/mapLayers/completeMap'
import type { HeldMap } from '@shared/mapLayers'
import type { MapSpace } from '@shared/maps'
import { HeldMapLayers, useLiveMap } from '../../HeldLayers'
import { useHeldView } from '../../useMap'
import { CellMarks } from './CellMarks'

/**
 * The cells a change replaces, dashed: found on `map`, or, for a change already made in the store, on the map as it was
 * (`before`, read a chunk at a time: only its chunks in view are read).
 */
export function ReplacedCellMarks({ area, removed, map: given, before }: { area: Bounds; removed: readonly string[]; map: MapSpace; before: HeldMap | null }) {
  const map = useLiveMap(given)
  const was = useHeldView(before)
  const cells = useMemo(() => {
    const on = MapCells.of(was ? mapSpace(was, map.space) : map)
    return removed.flatMap((id) => on.find(id) ?? [])
  }, [removed, was, map])
  return (
    <HeldMapLayers held={before} space={given.space}>
      <CellMarks area={area} cells={cells} className="stroke-alert/70" dashed />
    </HeldMapLayers>
  )
}
