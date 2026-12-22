import { useRef, useState, type MouseEvent, type PointerEvent, type ReactNode } from 'react'
import { movedOutline, movedOutlinePoint, withPointAfter, withoutPoint } from '@shared/outlineEdit'
import type { SnapLines } from '@shared/boxEdit'
import type { Bounds, Point, Size } from '@shared/shapes'
import { cn } from '../../lib/cn'

const SLOP = 3

/** What changed an outline: moved whole, a point dragged, a point added, or a point removed. */
export type OutlineEdit = 'move' | 'point' | 'add' | 'remove'

export interface EditableOutlineProps {
  /** The outline's points, in the units of the area it covers. */
  points: Point[]
  /** How many units the positioned parent spans, and the units at its top-left corner. */
  extent: Size
  origin?: Point
  /** Shows its point handles. */
  selected?: boolean
  movable?: boolean
  /** Fewest points it keeps. */
  min?: number
  /** Points stay inside this; the whole area when not given. */
  within?: Bounds
  /** Lines points and the outline's box snap to while dragged (hold Alt to place freely). */
  snap?: SnapLines
  snapPx?: number
  onSelect?: () => void
  /** The outline while it is dragged, null when the drag ends. */
  onLive?: (points: Point[] | null) => void
  onCommit: (points: Point[], edit: OutlineEdit) => void
  onMenu?: (e: MouseEvent) => void
  title?: string
  /** Classes for the filled outline itself (fill, stroke). */
  shapeClassName?: string
  className?: string
  /** Drawn over the outline, positioned by the caller (a label, marks). */
  children?: ReactNode
}

/**
 * An outline you drag to move and reshape point by point: drag a corner, click a "+" on an edge to add one,
 * double-click or right-click a corner to remove it. Covers its positioned parent; the outline editor
 * everywhere shapes are free-form (scene click zones, picture areas, map places).
 */
export function EditableOutline({
  points,
  extent,
  origin = { x: 0, y: 0 },
  selected = false,
  movable = true,
  min = 3,
  within,
  snap,
  snapPx = 6,
  onSelect,
  onLive,
  onCommit,
  onMenu,
  title,
  shapeClassName,
  className,
  children
}: EditableOutlineProps) {
  const self = useRef<HTMLDivElement>(null)
  const drag = useRef<{ index: number | null; at: Point; perPx: Point; frame: DOMRect; moved: boolean; last: Point[] } | null>(null)
  const [live, setLive] = useState<Point[] | null>(null)
  const shown = live ?? points
  const area = within ?? { ...origin, ...extent }
  const pct = (p: Point) => ({ left: `${((p.x - origin.x) / extent.w) * 100}%`, top: `${((p.y - origin.y) / extent.h) * 100}%` })

  const begin = (index: number | null) => (e: PointerEvent) => {
    if (e.button !== 0 || (index === null && !movable)) return
    e.preventDefault()
    e.stopPropagation()
    const frame = self.current?.getBoundingClientRect()
    if (!frame || frame.width <= 0 || frame.height <= 0) return
    ;(e.currentTarget as Element).setPointerCapture(e.pointerId)
    drag.current = { index, at: { x: e.clientX, y: e.clientY }, perPx: { x: extent.w / frame.width, y: extent.h / frame.height }, frame, moved: false, last: points }
  }
  const move = (e: PointerEvent) => {
    const d = drag.current
    if (!d) return
    const px = { x: e.clientX - d.at.x, y: e.clientY - d.at.y }
    if (!d.moved && Math.hypot(px.x, px.y) < SLOP) return
    d.moved = true
    const options = { within: area, snap: snap && !e.altKey ? snap : undefined, tolerance: { x: snapPx * d.perPx.x, y: snapPx * d.perPx.y } }
    d.last =
      d.index === null
        ? movedOutline(points, { x: px.x * d.perPx.x, y: px.y * d.perPx.y }, options)
        : movedOutlinePoint(points, d.index, { x: origin.x + (e.clientX - d.frame.left) * d.perPx.x, y: origin.y + (e.clientY - d.frame.top) * d.perPx.y }, options)
    setLive(d.last)
    onLive?.(d.last)
  }
  const end = () => {
    const d = drag.current
    drag.current = null
    if (!d) return
    setLive(null)
    onLive?.(null)
    if (d.moved) onCommit(d.last, d.index === null ? 'move' : 'point')
    else onSelect?.()
  }
  const grip = (index: number | null) => ({ onPointerDown: begin(index), onPointerMove: move, onPointerUp: end, onPointerCancel: end })
  const remove = (index: number) => (e: MouseEvent) => {
    e.preventDefault()
    e.stopPropagation()
    if (points.length > min) onCommit(withoutPoint(points, index, min), 'remove')
  }

  return (
    <div ref={self} data-canvas-ui className={cn('pointer-events-none absolute inset-0', className)}>
      <svg viewBox={`${origin.x} ${origin.y} ${extent.w} ${extent.h}`} preserveAspectRatio="none" className="pointer-events-none absolute inset-0 h-full w-full overflow-visible">
        <polygon
          points={shown.map((p) => `${p.x},${p.y}`).join(' ')}
          data-hit
          {...grip(null)}
          onContextMenu={
            onMenu &&
            ((e) => {
              e.preventDefault()
              e.stopPropagation()
              onMenu(e)
            })
          }
          vectorEffect="non-scaling-stroke"
          strokeDasharray="6 4"
          className={cn('pointer-events-auto touch-none', movable && 'cursor-move', shapeClassName)}
        >
          {title && <title>{title}</title>}
        </polygon>
      </svg>
      {children}
      {selected &&
        shown.map((p, i) => {
          const next = shown[(i + 1) % shown.length]
          return (
            <span key={i}>
              <span
                data-hit
                title="Add a corner here"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation()
                  onCommit(withPointAfter(points, i), 'add')
                }}
                style={pct({ x: (p.x + next.x) / 2, y: (p.y + next.y) / 2 })}
                className="shape-handle shape-point shape-add pointer-events-auto cursor-copy"
              />
              <span
                data-hit
                title={points.length > min ? 'Drag to move · double-click or right-click to remove' : 'Drag to move'}
                {...grip(i)}
                onDoubleClick={remove(i)}
                onContextMenu={remove(i)}
                style={pct(p)}
                className="shape-handle shape-point shape-corner pointer-events-auto touch-none cursor-move"
              />
            </span>
          )
        })}
    </div>
  )
}
