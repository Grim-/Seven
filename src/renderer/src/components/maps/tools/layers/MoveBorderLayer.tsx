import { useEffect, useMemo, useRef, useState } from 'react'
import { moveMapBorder, withCellEdit, type MapCellEdit } from '@shared/game/cells/mapCellEdits'
import type { Point } from '@shared/shapes'
import { failed } from '../../../../lib/notify'
import { MapCells } from '@shared/game/cells/MapCells'
import type { CellEditHost } from '../cellTools'
import { useToolSurface } from '../ToolSurface'
import { CellMarks } from './CellMarks'

/** How near (screen pixels) the pointer must be to a corner or border edge to grab it; touch gets extra room. */
const GRAB_PX = 12
const GRAB_TOUCH_PX = 28

interface Drag {
  from: Point
  isCorner: boolean
  to: Point
  /** The edit the drag would make, or why it can't; null before the point has moved. */
  result: { edit: MapCellEdit } | { error: unknown } | null
}

/**
 * Drag a corner OR a border edge between cells: dragging a corner reshapes the cells meeting there; dragging an edge
 * inserts a new corner on the shared border and pulls a bend, keeping every cell's id.
 * Coalesces `moveMapBorder` topology evaluations to `requestAnimationFrame` so 240 Hz pointer moves never lag.
 */
export function MoveBorderLayer({ host }: { host: CellEditHost }) {
  const surface = useToolSurface(host)
  const [hover, setHover] = useState<{ point: Point; isCorner: boolean } | null>(null)
  const [drag, setDrag] = useState<Drag | null>(null)
  const pendingRef = useRef<{ from: Point; isCorner: boolean; to: Point } | null>(null)
  const rafRef = useRef<number | null>(null)
  const latestMapRef = useRef(host.map)
  latestMapRef.current = host.map
  const { area } = surface
  const cells = MapCells.of(host.map)
  const within = (touch: boolean) => (touch ? GRAB_TOUCH_PX : GRAB_PX) / Math.max(0.05, host.zoom || 1)

  useEffect(
    () => () => {
      if (rafRef.current !== null) window.cancelAnimationFrame(rafRef.current)
    },
    []
  )

  const reshaped = useMemo(() => {
    if (!drag?.result || !('edit' in drag.result)) return []
    const after = MapCells.of(withCellEdit(host.map, drag.result.edit))
    return drag.result.edit.changed.flatMap((id) => after.find(id) ?? [])
  }, [drag, host.map])

  const attempt = (from: Point, isCorner: boolean, to: Point): Drag => {
    if (from.x === to.x && from.y === to.y) return { from, isCorner, to, result: null }
    try {
      return { from, isCorner, to, result: { edit: moveMapBorder(latestMapRef.current, from, to) } }
    } catch (error) {
      return { from, isCorner, to, result: { error } }
    }
  }

  const scheduleAttempt = () => {
    if (rafRef.current !== null) return
    rafRef.current = window.requestAnimationFrame(() => {
      rafRef.current = null
      const p = pendingRef.current
      if (!p) return
      const next = attempt(p.from, p.isCorner, p.to)
      setDrag(next)
      surface.cursor.badge(
        next.result && 'error' in next.result ? 'Not allowed here' : p.isCorner ? undefined : 'Insert corner',
        p.to.x,
        p.to.y
      )
    })
  }

  const handle = drag ? { point: drag.to, isCorner: drag.isCorner } : hover
  const r = within(false) / 2
  return surface.render(
    {
      down: (e, { point }) => {
        const hit = cells.borderPoint(point, within(e.pointerType === 'touch'))
        if (!hit) return
        e.currentTarget.setPointerCapture(e.pointerId)
        pendingRef.current = { from: hit.point, isCorner: hit.isCorner, to: hit.point }
        setDrag({ from: hit.point, isCorner: hit.isCorner, to: hit.point, result: null })
      },
      move: (e, { point }) => {
        if (pendingRef.current) {
          pendingRef.current = { ...pendingRef.current, to: point }
          scheduleAttempt()
          return
        }
        const near = cells.borderPoint(point, within(e.pointerType === 'touch'))
        setHover((prev) =>
          prev?.point.x === near?.point.x && prev?.point.y === near?.point.y && prev?.isCorner === near?.isCorner
            ? prev
            : near
        )
      },
      up: (_e, { point }) => {
        const p = pendingRef.current
        if (!p) return
        pendingRef.current = null
        if (rafRef.current !== null) {
          window.cancelAnimationFrame(rafRef.current)
          rafRef.current = null
        }
        const finalDrag = attempt(p.from, p.isCorner, point)
        setDrag(null)
        surface.cursor.badge(undefined, 0, 0)
        if (!finalDrag.result || (finalDrag.to.x === finalDrag.from.x && finalDrag.to.y === finalDrag.from.y)) return
        if ('edit' in finalDrag.result) {
          try {
            host.applyCellEdit(finalDrag.result.edit, p.isCorner ? 'Move border' : 'Bend border')
          } catch (err) {
            failed('Could not move the border')(err)
          }
          return
        }
        failed('Could not move the border')(finalDrag.result.error)
      },
      leave: () => {
        if (!pendingRef.current) setHover(null)
      },
      dropGesture: () => {
        if (!pendingRef.current && !drag) return false
        pendingRef.current = null
        if (rafRef.current !== null) {
          window.cancelAnimationFrame(rafRef.current)
          rafRef.current = null
        }
        setDrag(null)
        surface.cursor.badge(undefined, 0, 0)
        return true
      }
    },
    'border-transparent',
    <CellMarks area={area} cells={reshaped} className="fill-accent/15 stroke-accent">
      {drag && (
        <line
          x1={drag.from.x}
          y1={drag.from.y}
          x2={drag.to.x}
          y2={drag.to.y}
          className="stroke-dim"
          strokeWidth={1.5}
          strokeDasharray="4 3"
          vectorEffect="non-scaling-stroke"
        />
      )}
      {handle && (
        <circle
          cx={handle.point.x}
          cy={handle.point.y}
          r={handle.isCorner ? r : r * 0.78}
          className={
            drag?.result && 'error' in drag.result
              ? 'fill-alert/40 stroke-alert'
              : handle.isCorner
                ? 'fill-accent/40 stroke-accent'
                : 'fill-tint-cyan/40 stroke-tint-cyan'
          }
          strokeWidth={2}
          vectorEffect="non-scaling-stroke"
        />
      )}
    </CellMarks>
  )
}
