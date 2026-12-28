import { useState } from 'react'
import type { Point, ShapeForm, ShapeKind } from '@shared/shapes'
import { boxSvg } from '../../../space/boxFrame'
import { useToolSurface, type ToolSurfaceHost } from '../ToolSurface'

/** How close (in screen pixels) a click must be to the first corner to close an outline. */
const CLOSE_PX = 10
/** The smallest box side a drag makes (map pixels); a shorter drag is a stray click. */
const MIN_SIDE = 4

const boxOf = (a: Point, b: Point): ShapeForm => ({ kind: 'box', x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(b.x - a.x), h: Math.abs(b.y - a.y) })

/** The outline `corners` make, once there are enough of them to close. */
export const closedOutline = (corners: readonly Point[]): ShapeForm | null => (corners.length >= 3 ? { kind: 'outline', points: [...corners] } : null)

/**
 * Draws one shape on the map: a box by dragging, or an outline by clicking its corners (click the first corner or
 * double-click to close it). The outline's corners so far are the tool's (`corners`, `onCorners`), so its own keys can
 * close it or take a corner back. Right-click drops the shape being drawn; with none, it lets go as every tool does.
 */
export function ShapeDrawLayer({ host, kind, corners, onCorners, onDrawn }: { host: ToolSurfaceHost; kind: ShapeKind; corners: readonly Point[]; onCorners(corners: Point[]): void; onDrawn(form: ShapeForm): void }) {
  const surface = useToolSurface(host)
  const [start, setStart] = useState<Point | null>(null)
  const [pointer, setPointer] = useState<Point | null>(null)
  const zoom = host.zoom || 1

  const outlineDown = (at: Point, double: boolean) => {
    const first = corners[0]
    const closed = closedOutline(corners)
    if (closed && (double || Math.hypot(at.x - first.x, at.y - first.y) * zoom <= CLOSE_PX)) {
      onCorners([])
      return onDrawn(closed)
    }
    onCorners([...corners, at])
  }

  const drawing = kind === 'box' && start && pointer ? boxOf(start, pointer) : null
  const trail = kind === 'outline' && corners.length ? [...corners, ...(pointer ? [pointer] : [])] : []
  const closable = corners.length >= 3

  return surface.render(
    {
      down: (e, { point }) => {
        if (kind === 'outline') return outlineDown(point, e.detail >= 2)
        setStart(point)
        e.currentTarget.setPointerCapture(e.pointerId)
      },
      move: (_e, { point }) => setPointer(point),
      up: (_e, { point }) => {
        if (kind !== 'box' || !start) return
        const form = boxOf(start, point)
        setStart(null)
        if (form.kind === 'box' && form.w >= MIN_SIDE && form.h >= MIN_SIDE) onDrawn(form)
      },
      leave: () => setPointer(null),
      dropGesture: () => {
        const had = Boolean(start) || corners.length > 0
        setStart(null)
        if (corners.length) onCorners([])
        return had
      }
    },
    'border-accent bg-accent/15',
    <svg {...boxSvg(surface.area)} className="pointer-events-none absolute max-w-none overflow-visible" fill="none">
      {drawing && drawing.kind === 'box' && (
        <rect x={drawing.x} y={drawing.y} width={drawing.w} height={drawing.h} className="fill-accent/15 stroke-accent" strokeWidth={2 / zoom} strokeDasharray={`${6 / zoom} ${4 / zoom}`} />
      )}
      {trail.length > 0 && (
        <>
          <polyline points={trail.map((p) => `${p.x},${p.y}`).join(' ')} className="fill-accent/10 stroke-accent" strokeWidth={2 / zoom} strokeDasharray={`${6 / zoom} ${4 / zoom}`} />
          {corners.map((p, i) => (
            <circle key={i} cx={p.x} cy={p.y} r={(i === 0 && closable ? 6 : 4) / zoom} className={i === 0 && closable ? 'fill-accent stroke-ink' : 'fill-accent stroke-accent'} strokeWidth={1 / zoom} />
          ))}
        </>
      )}
    </svg>
  )
}
