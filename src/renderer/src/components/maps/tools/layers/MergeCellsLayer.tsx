import { useMemo, useState } from 'react'
import type { MapCell } from '@shared/game/geography'
import { MapCells } from '@shared/game/cells/MapCells'
import type { CellEditHost } from '../cellTools'
import { useToolSurface } from '../ToolSurface'
import { CellMarks } from './CellMarks'

/** Click cells to pick or unpick them (Merge's Enter key merges them). */
export function MergeCellsLayer({ host, picked, onPick }: { host: CellEditHost; picked: string[]; onPick(ids: string[]): void }) {
  const surface = useToolSurface(host)
  const [hover, setHover] = useState<MapCell | null>(null)
  const { area } = surface
  const cells = MapCells.of(host.map)
  const pickedCells = useMemo(() => picked.flatMap((id) => cells.find(id) ?? []), [cells, picked])


  return surface.render(
    {
      down: (_e, { point }) => {
        const cell = cells.at(point)
        if (!cell) return
        onPick(picked.includes(cell.id) ? picked.filter((id) => id !== cell.id) : [...picked, cell.id])
      },
      move: (_e, { point }) => {
        const cell = cells.at(point)
        setHover((prev) => (prev?.id === cell?.id ? prev : cell))
      },
      leave: () => setHover(null),
      dropGesture: () => {
        if (!picked.length) return false
        onPick([])
        return true
      }
    },
    'border-transparent',
    <>
      <CellMarks area={area} cells={pickedCells} className="fill-accent/30 stroke-accent" />
      {hover && !picked.includes(hover.id) && <CellMarks area={area} cells={[hover]} className="fill-accent/10 stroke-accent/60" />}
    </>
  )
}
