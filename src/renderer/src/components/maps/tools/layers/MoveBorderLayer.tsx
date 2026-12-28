import { useMemo, useState } from 'react'
import { moveMapBorder, withCellEdit, type MapCellEdit } from '@shared/game/cells/mapCellEdits'
import type { Point } from '@shared/shapes'
import { failed } from '../../../../lib/notify'
import { MapCells } from '@shared/game/cells/MapCells'
import type { CellEditHost } from '../cellTools'
import { useToolSurface } from '../ToolSurface'
import { CellMarks } from './CellMarks'

/** How near (screen pixels) the pointer must be to a corner to grab it; a finger gets more room than a mouse. */
const GRAB_PX = 12
const GRAB_TOUCH_PX = 28

interface Drag {
  from: Point
  to: Point
  /** The edit the drag would make, or why it can't; null before the corner has moved. */
  result: { edit: MapCellEdit } | { error: unknown } | null
}

/** Drag a corner of the border between cells; the cells around it are reshaped and keep their ids. */
export function MoveBorderLayer({ host }: { host: CellEditHost }) {
  const surface = useToolSurface(host)
  const [corner, setCorner] = useState<Point | null>(null)
  const [drag, setDrag] = useState<Drag | null>(null)
  const { area } = surface
  const cells = MapCells.of(host.map)
  const within = (touch: boolean) => (touch ? GRAB_TOUCH_PX : GRAB_PX) / Math.max(0.05, host.zoom || 1)

  const reshaped = useMemo(() => {
    if (!drag?.result || !('edit' in drag.result)) return []
    const after = MapCells.of(withCellEdit(host.map, drag.result.edit))
    return drag.result.edit.changed.flatMap((id) => after.find(id) ?? [])
  }, [drag, host.map])

  const attempt = (from: Point, to: Point): Drag => {
    try {
      return { from, to, result: { edit: moveMapBorder(host.map, from, to) } }
    } catch (error) {
      return { from, to, result: { error } }
    }
  }

  const handle = drag?.to ?? corner
  return surface.render(
    {
      down: (e, { point }) => {
        const from = cells.corner(point, within(e.pointerType === 'touch'))
        if (from) setDrag({ from, to: from, result: null })
      },
      move: (e, { point }) => {
        if (drag) {
          const next = attempt(drag.from, point)
          setDrag(next)
          surface.cursor.badge(next.result && 'error' in next.result ? 'Not allowed here' : undefined, point.x, point.y)
          return
        }
        const near = cells.corner(point, within(e.pointerType === 'touch'))
        setCorner((prev) => (prev === near ? prev : near))
      },
      up: () => {
        if (!drag) return
        setDrag(null)
        surface.cursor.badge(undefined, 0, 0)
        if (!drag.result || (drag.to.x === drag.from.x && drag.to.y === drag.from.y)) return
        if ('edit' in drag.result) {
          try {
            host.applyCellEdit(drag.result.edit, 'Move border')
          } catch (err) {
            failed('Could not move the border')(err)
          }
          return
        }
        failed('Could not move the border')(drag.result.error)
      },
      leave: () => setCorner(null),
      dropGesture: () => {
        if (!drag) return false
        setDrag(null)
        surface.cursor.badge(undefined, 0, 0)
        return true
      }
    },
    'border-transparent',
    <CellMarks area={area} cells={reshaped} className="fill-accent/15 stroke-accent">
      {drag && <line x1={drag.from.x} y1={drag.from.y} x2={drag.to.x} y2={drag.to.y} className="stroke-dim" strokeWidth={1.5} strokeDasharray="4 3" vectorEffect="non-scaling-stroke" />}
      {handle && (
        <circle
          cx={handle.x}
          cy={handle.y}
          r={within(false) / 2}
          className={drag?.result && 'error' in drag.result ? 'fill-alert/40 stroke-alert' : 'fill-accent/40 stroke-accent'}
          strokeWidth={2}
          vectorEffect="non-scaling-stroke"
        />
      )}
    </CellMarks>
  )
}
