import { useEffect, useRef } from 'react'
import type { Point, ShapeForm, ShapeKind } from '@shared/shapes'
import { boxSvg } from '../../../space/boxFrame'
import { useToolSurface, type ToolSurfaceHost } from '../ToolSurface'

/** How close (in screen pixels) a click must be to the first corner to close an outline. */
const CLOSE_PX = 10
/** The smallest box side a drag makes (map pixels); a shorter drag is a stray click. */
const MIN_SIDE = 4

const boxOf = (a: Point, b: Point): Extract<ShapeForm, { kind: 'box' }> => ({
  kind: 'box',
  x: Math.min(a.x, b.x),
  y: Math.min(a.y, b.y),
  w: Math.abs(b.x - a.x),
  h: Math.abs(b.y - a.y)
})

/** The outline `corners` make, once there are enough of them to close. */
export const closedOutline = (corners: readonly Point[]): ShapeForm | null =>
  corners.length >= 3 ? { kind: 'outline', points: [...corners] } : null

/**
 * Draws one shape on the map: a box by dragging, or an outline by clicking its corners (click the first corner or
 * double-click to close it). Rubber-band previews update imperatively on the SVG DOM so `pointermove` triggers zero
 * React re-renders. Right-click drops the shape being drawn; with none, it lets go as every tool does.
 */
export function ShapeDrawLayer({
  host,
  kind,
  corners,
  onCorners,
  onDrawn,
  onClick
}: {
  host: ToolSurfaceHost
  kind: ShapeKind
  corners: readonly Point[]
  onCorners(corners: Point[]): void
  onDrawn(form: ShapeForm): void
  /** A click that drew nothing, while drawing boxes. */
  onClick?(at: Point): void
}) {
  const surface = useToolSurface(host)
  const startRef = useRef<Point | null>(null)
  const pointerRef = useRef<Point | null>(null)
  const rectRef = useRef<SVGRectElement>(null)
  const polyRef = useRef<SVGPolylineElement>(null)
  const zoom = host.zoom || 1

  const syncPreview = () => {
    const start = startRef.current
    const pointer = pointerRef.current
    const rect = rectRef.current
    if (rect) {
      if (kind === 'box' && start && pointer) {
        const b = boxOf(start, pointer)
        rect.style.display = ''
        rect.setAttribute('x', String(b.x))
        rect.setAttribute('y', String(b.y))
        rect.setAttribute('width', String(b.w))
        rect.setAttribute('height', String(b.h))
      } else {
        rect.style.display = 'none'
      }
    }
    const poly = polyRef.current
    if (poly) {
      if (kind === 'outline' && corners.length > 0) {
        const pts = pointer ? [...corners, pointer] : corners
        poly.style.display = ''
        poly.setAttribute('points', pts.map((p) => `${p.x},${p.y}`).join(' '))
      } else {
        poly.style.display = 'none'
      }
    }
  }

  useEffect(() => {
    syncPreview()
  })

  const outlineDown = (at: Point, double: boolean) => {
    const first = corners[0]
    const closed = closedOutline(corners)
    if (closed && first && (double || Math.hypot(at.x - first.x, at.y - first.y) * zoom <= CLOSE_PX)) {
      onCorners([])
      return onDrawn(closed)
    }
    onCorners([...corners, at])
  }

  const closable = corners.length >= 3

  return surface.render(
    {
      down: (e, { point }) => {
        pointerRef.current = point
        if (kind === 'outline') return outlineDown(point, e.detail >= 2)
        startRef.current = point
        e.currentTarget.setPointerCapture(e.pointerId)
        syncPreview()
      },
      move: (_e, { point }) => {
        pointerRef.current = point
        syncPreview()
      },
      up: (_e, { point }) => {
        if (kind !== 'box' || !startRef.current) return
        const form = boxOf(startRef.current, point)
        startRef.current = null
        syncPreview()
        if (form.w >= MIN_SIDE && form.h >= MIN_SIDE) onDrawn(form)
        else onClick?.(point)
      },
      leave: () => {
        pointerRef.current = null
        syncPreview()
      },
      dropGesture: () => {
        const had = Boolean(startRef.current) || corners.length > 0
        startRef.current = null
        syncPreview()
        if (corners.length) onCorners([])
        return had
      }
    },
    'border-accent bg-accent/15',
    <svg {...boxSvg(surface.captureArea)} className="pointer-events-none absolute max-w-none overflow-visible" fill="none">
      <rect
        ref={rectRef}
        style={{ display: 'none' }}
        className="fill-accent/15 stroke-accent"
        strokeWidth={2 / zoom}
        strokeDasharray={`${6 / zoom} ${4 / zoom}`}
      />
      <polyline
        ref={polyRef}
        style={{ display: 'none' }}
        className="fill-accent/10 stroke-accent"
        strokeWidth={2 / zoom}
        strokeDasharray={`${6 / zoom} ${4 / zoom}`}
      />
      {kind === 'outline' &&
        corners.map((p, i) => (
          <circle
            key={i}
            cx={p.x}
            cy={p.y}
            r={(i === 0 && closable ? 6 : 4) / zoom}
            className={i === 0 && closable ? 'fill-accent stroke-ink' : 'fill-accent stroke-accent'}
            strokeWidth={1 / zoom}
          />
        ))}
    </svg>
  )
}
