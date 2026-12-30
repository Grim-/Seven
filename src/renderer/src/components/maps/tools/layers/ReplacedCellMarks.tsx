import { useMemo } from 'react'
import type { Bounds } from '@shared/shapes'
import { MapCells } from '@shared/game/cells/MapCells'
import type { MapSpace } from '@shared/maps'
import { useLiveMap } from '../../HeldLayers'
import { CellMarks } from './CellMarks'

/** The cells of `map` a file's import replaces, dashed. */
export function ReplacedCellMarks({ area, removed, map: given }: { area: Bounds; removed: readonly string[]; map: MapSpace }) {
  const map = useLiveMap(given)
  const cells = useMemo(() => {
    const on = MapCells.of(map)
    return removed.flatMap((id) => on.find(id) ?? [])
  }, [removed, map])
  return <CellMarks area={area} cells={cells} className="stroke-alert/70" dashed />
}
