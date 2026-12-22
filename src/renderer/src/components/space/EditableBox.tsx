import { useRef, useState, type HTMLAttributes, type MouseEvent, type PointerEvent, type ReactNode } from 'react'
import { BOX_HANDLES, editBox, snapBox, type BoxEditOptions, type BoxGrip, type SnapLines } from '@shared/boxEdit'
import type { Bounds, Point, Size } from '@shared/shapes'
import { cn } from '../../lib/cn'

const SLOP = 3

const HANDLE_AT: Record<Exclude<BoxGrip, 'move'>, string> = {
  nw: '-left-1 -top-1 cursor-nwse-resize',
  n: 'left-[calc(50%-4px)] -top-1 cursor-ns-resize',
  ne: '-right-1 -top-1 cursor-nesw-resize',
  e: '-right-1 top-[calc(50%-4px)] cursor-ew-resize',
  se: '-right-1 -bottom-1 cursor-nwse-resize',
  s: 'left-[calc(50%-4px)] -bottom-1 cursor-ns-resize',
  sw: '-left-1 -bottom-1 cursor-nesw-resize',
  w: '-left-1 top-[calc(50%-4px)] cursor-ew-resize'
}

export interface EditableBoxProps extends Omit<HTMLAttributes<HTMLDivElement>, 'children' | 'className' | 'title' | 'style' | 'onContextMenu' | 'onDoubleClick' | 'onPointerDown' | 'onPointerMove' | 'onPointerUp' | 'onPointerCancel'> {
  /** Runtime-only extra style, such as an animation delay. */
  style?: HTMLAttributes<HTMLDivElement>['style']
  /** The box, in the units of the area it sits in. */
  box: Bounds
  /** How many units the positioned parent spans, and the units at its top-left corner. */
  extent: Size
  origin?: Point
  /** Shows the handles. */
  selected?: boolean
  /** Which handles it has; none means it only moves. */
  handles?: readonly Exclude<BoxGrip, 'move'>[]
  /** It can be dragged by its body. */
  movable?: boolean
  options?: BoxEditOptions
  /** Lines its edges and centre snap to while dragged (hold Alt to place freely). */
  snap?: SnapLines
  /** How close, in screen pixels, a line pulls. */
  snapPx?: number
  onSelect?: () => void
  /** The box while it is dragged, null when the drag ends. */
  onLive?: (box: Bounds | null) => void
  onCommit: (box: Bounds, grip: BoxGrip) => void
  onMenu?: (e: MouseEvent) => void
  onDoubleClick?: (e: MouseEvent) => void
  title?: string
  className?: string
  children?: ReactNode
}

/**
 * A box you drag to move and shape by its eight handles, snapping to guide lines (Alt places freely,
 * Shift flips keep-shape on corners). The one way boxes are edited on any picture, map or stage.
 */
export function EditableBox({
  box,
  extent,
  origin = { x: 0, y: 0 },
  selected = false,
  handles = BOX_HANDLES,
  movable = true,
  options,
  snap,
  snapPx = 6,
  onSelect,
  onLive,
  onCommit,
  onMenu,
  onDoubleClick,
  title,
  className,
  children,
  style,
  ...rest
}: EditableBoxProps) {
  const self = useRef<HTMLDivElement>(null)
  const drag = useRef<{ grip: BoxGrip; at: Point; perPx: Point; moved: boolean; last: Bounds } | null>(null)
  const [live, setLive] = useState<Bounds | null>(null)
  const shown = live ?? box

  const begin = (grip: BoxGrip) => (e: PointerEvent) => {
    if (e.button !== 0) return
    e.preventDefault()
    e.stopPropagation()
    const frame = self.current?.offsetParent?.getBoundingClientRect()
    if (!frame || frame.width <= 0 || frame.height <= 0) return
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = { grip, at: { x: e.clientX, y: e.clientY }, perPx: { x: extent.w / frame.width, y: extent.h / frame.height }, moved: false, last: box }
  }
  const move = (e: PointerEvent) => {
    const d = drag.current
    if (!d) return
    const px = { x: e.clientX - d.at.x, y: e.clientY - d.at.y }
    if (d.grip === 'move' && !movable) return
    if (!d.moved && Math.hypot(px.x, px.y) < SLOP) return
    d.moved = true
    const keepAspect = Boolean(options?.keepAspect) !== e.shiftKey
    const edited = editBox(box, d.grip, { x: px.x * d.perPx.x, y: px.y * d.perPx.y }, { ...options, keepAspect })
    d.last = snap && !e.altKey ? snapBox(edited, d.grip, snap, { x: snapPx * d.perPx.x, y: snapPx * d.perPx.y }) : edited
    setLive(d.last)
    onLive?.(d.last)
  }
  const end = () => {
    const d = drag.current
    drag.current = null
    if (!d) return
    setLive(null)
    onLive?.(null)
    if (d.moved) onCommit(d.last, d.grip)
    else onSelect?.()
  }
  const grip = (g: BoxGrip) => ({ onPointerDown: begin(g), onPointerMove: move, onPointerUp: end, onPointerCancel: end })

  return (
    <div
      {...rest}
      ref={self}
      data-canvas-ui
      data-hit
      title={title}
      {...grip('move')}
      onContextMenu={
        onMenu &&
        ((e) => {
          e.preventDefault()
          e.stopPropagation()
          onMenu(e)
        })
      }
      onDoubleClick={onDoubleClick}
      className={cn('absolute touch-none', movable && 'cursor-move', className)}
      style={{
        ...style,
        left: `${((shown.x - origin.x) / extent.w) * 100}%`,
        top: `${((shown.y - origin.y) / extent.h) * 100}%`,
        width: `${(shown.w / extent.w) * 100}%`,
        height: `${(shown.h / extent.h) * 100}%`
      }}
    >
      {children}
      {selected && handles.map((h) => <span key={h} {...grip(h)} className={cn('shape-handle pointer-events-auto touch-none', HANDLE_AT[h])} />)}
    </div>
  )
}
