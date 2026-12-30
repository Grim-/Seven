import { useEffect, useRef, useState, type HTMLAttributes, type MouseEvent, type PointerEvent, type ReactNode } from 'react'
import { BOX_HANDLES, editBox, snapBox, type BoxEditOptions, type BoxGrip, type SnapLines } from '@shared/boxEdit'
import type { Bounds, Point, Size } from '@shared/shapes'
import { cn } from '../../lib/cn'
import { swallowNextContextMenu } from '../../lib/contextMenuSwallow'
import { useEscapeLayer } from '../../lib/escape'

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
  /** Uniform grid step (`w`, `h`) to snap edges to when active (`Alt` inverts). */
  gridStep?: Size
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

function snapBoxToGrid(b: Bounds, grip: BoxGrip, step: Size, min = 16): Bounds {
  const sx = (v: number) => Math.round(v / step.w) * step.w
  const sy = (v: number) => Math.round(v / step.h) * step.h
  if (grip === 'move') return { ...b, x: sx(b.x), y: sy(b.y) }
  const x0 = grip.includes('w') ? sx(b.x) : b.x
  const x1 = grip.includes('e') ? sx(b.x + b.w) : b.x + b.w
  const y0 = grip.includes('n') ? sy(b.y) : b.y
  const y1 = grip.includes('s') ? sy(b.y + b.h) : b.y + b.h
  return {
    x: Math.min(x0, x1 - min),
    y: Math.min(y0, y1 - min),
    w: Math.max(min, x1 - x0),
    h: Math.max(min, y1 - y0)
  }
}

/**
 * A box you drag to move and shape by its eight handles, snapping to guide lines or grid tiles (Alt inverts,
 * Shift flips keep-shape on corners, Right-Click or Escape cancels mid-drag).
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
  gridStep,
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
  const rafRef = useRef<number | null>(null)
  const [live, setLive] = useState<Bounds | null>(null)
  const shown = live ?? box

  const clearRaf = () => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current)
      rafRef.current = null
    }
  }

  useEffect(() => clearRaf, [])

  const cancel = () => {
    clearRaf()
    if (!drag.current) return
    drag.current = null
    setLive(null)
    onLive?.(null)
  }

  useEscapeLayer(live !== null, cancel)

  const begin = (grip: BoxGrip) => (e: PointerEvent) => {
    if (e.button === 2 && drag.current) {
      e.preventDefault()
      e.stopPropagation()
      swallowNextContextMenu()
      cancel()
      return
    }
    // Leave Ctrl/Cmd+Click on the body untouched for multi-select toggling in `useThingPicking`.
    if (e.button !== 0 || (grip === 'move' && (e.ctrlKey || e.metaKey))) return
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
    if (e.button === 2 || (e.buttons & 2) !== 0) {
      e.preventDefault()
      e.stopPropagation()
      swallowNextContextMenu()
      cancel()
      return
    }
    const px = { x: e.clientX - d.at.x, y: e.clientY - d.at.y }
    if (d.grip === 'move' && !movable) return
    if (!d.moved && Math.hypot(px.x, px.y) < SLOP) return
    d.moved = true
    const keepAspect = Boolean(options?.keepAspect) !== e.shiftKey
    let edited = editBox(box, d.grip, { x: px.x * d.perPx.x, y: px.y * d.perPx.y }, { ...options, keepAspect })
    if (gridStep && !e.altKey) {
      edited = snapBoxToGrid(edited, d.grip, gridStep, typeof options?.min === 'number' ? options.min : 16)
    } else if (snap && !e.altKey) {
      edited = snapBox(edited, d.grip, snap, { x: snapPx * d.perPx.x, y: snapPx * d.perPx.y })
    }
    d.last = edited
    if (rafRef.current === null) {
      rafRef.current = window.requestAnimationFrame(() => {
        rafRef.current = null
        if (!drag.current) return
        setLive(drag.current.last)
        onLive?.(drag.current.last)
      })
    }
  }

  const end = () => {
    clearRaf()
    const d = drag.current
    drag.current = null
    if (!d) return
    setLive(null)
    onLive?.(null)
    if (d.moved) onCommit(d.last, d.grip)
    else onSelect?.()
  }

  const grip = (g: BoxGrip) => ({ onPointerDown: begin(g), onPointerMove: move, onPointerUp: end, onPointerCancel: cancel })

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
      {selected && handles.map((h) => <span key={h} data-keep {...grip(h)} className={cn('shape-handle pointer-events-auto touch-none', HANDLE_AT[h])} />)}
    </div>
  )
}
