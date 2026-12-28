import { useState } from 'react'
import { splitMapCell } from '@shared/game/cells/mapCellEdits'
import type { MapCell } from '@shared/game/geography'
import { MapCells } from '@shared/game/cells/MapCells'
import type { Point } from '@shared/shapes'
import { failed } from '../../../../lib/notify'
import type { CellEditHost } from '../cellTools'
import { useToolSurface } from '../ToolSurface'
import { CellMarks } from './CellMarks'

/** Drag a line across a cell to cut it in two along that line. */
export function SplitCellLayer({ host }: { host: CellEditHost }) {
  const surface = useToolSurface(host)
  const [hover, setHover] = useState<MapCell | null>(null)
  const [line, setLine] = useState<{ cell: MapCell; a: Point; b: Point } | null>(null)
  const { area } = surface
  const shown = line?.cell ?? hover

  return surface.render(
    {
      down: (_e, { point }) => {
        const cell = MapCells.of(host.map).at(point)
        if (cell) setLine({ cell, a: point, b: point })
      },
      move: (_e, { point }) => {
        if (line) {
          setLine({ ...line, b: point })
          return
        }
        const cell = MapCells.of(host.map).at(point)
        setHover((prev) => (prev?.id === cell?.id ? prev : cell))
      },
      up: (_e, { point }) => {
        if (!line) return
        setLine(null)
        if (point.x === line.a.x && point.y === line.a.y) return
        try {
          host.applyCellEdit(splitMapCell(host.map, line.cell.id, line.a, point), 'Split cell')
        } catch (err) {
          failed('Could not split the cell')(err)
        }
      },
      leave: () => setHover(null),
      dropGesture: () => {
        if (!line) return false
        setLine(null)
        return true
      }
    },
    'border-transparent',
    <CellMarks area={area} cells={shown ? [shown] : []} className="fill-accent/15 stroke-accent">
      {line && (
        <line x1={line.a.x} y1={line.a.y} x2={line.b.x} y2={line.b.y} className="stroke-warn" strokeWidth={2.5} strokeDasharray="6 4" vectorEffect="non-scaling-stroke" />
      )}
    </CellMarks>
  )
}
