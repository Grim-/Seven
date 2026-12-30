import { useEffect, useRef, useState } from 'react'
import { cellsToSplitAlong, splitMapCellsAlong } from '@shared/game/cells/mapCellEdits'
import type { MapCell } from '@shared/game/geography'
import { MapCells } from '@shared/game/cells/MapCells'
import type { Point } from '@shared/shapes'
import { failed } from '../../../../lib/notify'
import type { CellEditHost } from '../cellTools'
import { useToolSurface } from '../ToolSurface'
import { CellMarks } from './CellMarks'

const sameCellIds = (a: readonly MapCell[], b: readonly MapCell[]) =>
  a.length === b.length && a.every((c, i) => c.id === b[i]?.id)

/**
 * Drag a line across one or more cells (starting inside or outside a cell) to slice them cleanly along that line.
 * Updates the SVG cut line imperatively on `pointermove` and throttles cell-highlight updates to `requestAnimationFrame`.
 */
export function SplitCellLayer({ host }: { host: CellEditHost }) {
  const surface = useToolSurface(host)
  const [shown, setShown] = useState<MapCell[]>([])
  const [cutting, setCutting] = useState(false)
  const lineElRef = useRef<SVGLineElement>(null)
  const dragRef = useRef<{ a: Point; b: Point } | null>(null)
  const rafRef = useRef<number | null>(null)
  const { area } = surface

  useEffect(
    () => () => {
      if (rafRef.current !== null) window.cancelAnimationFrame(rafRef.current)
    },
    []
  )

  const syncLineDom = (a: Point, b: Point) => {
    const el = lineElRef.current
    if (!el) return
    el.setAttribute('x1', String(a.x))
    el.setAttribute('y1', String(a.y))
    el.setAttribute('x2', String(b.x))
    el.setAttribute('y2', String(b.y))
  }

  const scheduleHighlight = (compute: () => MapCell[]) => {
    if (rafRef.current !== null) return
    rafRef.current = window.requestAnimationFrame(() => {
      rafRef.current = null
      const next = compute()
      setShown((prev) => (sameCellIds(prev, next) ? prev : next))
      if (dragRef.current) {
        surface.cursor.badge(
          next.length > 0 ? `Split ${next.length} cell${next.length === 1 ? '' : 's'}` : undefined,
          dragRef.current.b.x,
          dragRef.current.b.y
        )
      }
    })
  }

  return surface.render(
    {
      down: (e, { point }) => {
        if (!MapCells.of(host.map).any) return
        e.currentTarget.setPointerCapture(e.pointerId)
        dragRef.current = { a: point, b: point }
        setCutting(true)
        window.requestAnimationFrame(() => {
          if (dragRef.current) syncLineDom(dragRef.current.a, dragRef.current.b)
        })
      },
      move: (_e, { point }) => {
        const drag = dragRef.current
        if (drag) {
          drag.b = point
          syncLineDom(drag.a, point)
          scheduleHighlight(() => cellsToSplitAlong(host.map, drag.a, point))
          return
        }
        scheduleHighlight(() => {
          const cell = MapCells.of(host.map).at(point)
          return cell ? [cell] : []
        })
      },
      up: (_e, { point }) => {
        const drag = dragRef.current
        if (!drag) return
        dragRef.current = null
        setCutting(false)
        surface.cursor.badge(undefined, 0, 0)
        if (Math.hypot(point.x - drag.a.x, point.y - drag.a.y) < 3) return
        try {
          const targets = cellsToSplitAlong(host.map, drag.a, point)
          if (!targets.length) return
          host.applyCellEdit(splitMapCellsAlong(host.map, drag.a, point), targets.length > 1 ? `Split ${targets.length} cells` : 'Split cell')
          setShown([])
        } catch (err) {
          failed('Could not split the cell')(err)
        }
      },
      leave: () => {
        if (!dragRef.current) setShown([])
      },
      dropGesture: () => {
        if (!dragRef.current) return false
        dragRef.current = null
        setCutting(false)
        setShown([])
        surface.cursor.badge(undefined, 0, 0)
        return true
      }
    },
    'border-transparent',
    <CellMarks area={area} cells={shown} className="fill-accent/15 stroke-accent">
      {cutting && (
        <line
          ref={lineElRef}
          className="stroke-warn"
          strokeWidth={2.5}
          strokeDasharray="6 4"
          vectorEffect="non-scaling-stroke"
        />
      )}
    </CellMarks>
  )
}
