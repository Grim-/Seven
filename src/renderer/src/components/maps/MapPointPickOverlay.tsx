import { useState, type MouseEvent, type PointerEvent } from 'react'
import { Crosshair, X } from 'lucide-react'
import type { Bounds, Point } from '@shared/shapes'
import { useEscapeLayer } from '../../lib/escape'
import { boxPlace, boxSvg, spotOver } from '../space/boxFrame'
import { useViewArea } from '../space/viewZoom'
import { Button } from '../ui'
import { useMapPointPick } from './mapPointPick'

/**
 * Click-to-pick overlay over all that is on screen, rendered inside map viewports whenever
 * `useMapPointPick` is armed. Lets users click directly on the map (or past its edge) to place
 * interaction points, spawners, or zone positions instead of typing coordinates.
 * `mapArea` is the map's own box, covered when it is drawn outside a view.
 */
export function MapPointPickCanvasLayer({ mapArea }: { mapArea: Bounds }) {
  const area = useViewArea() ?? mapArea
  const request = useMapPointPick((s) => s.request)
  const cancel = useMapPointPick((s) => s.cancel)
  const [cursor, setCursor] = useState<Point | null>(null)

  useEscapeLayer(Boolean(request), cancel)

  if (!request) return null

  const pointFromEvent = (e: PointerEvent<HTMLDivElement> | MouseEvent<HTMLDivElement>): Point => {
    const at = spotOver(e.currentTarget, area, e)
    return { x: Math.round(at.x), y: Math.round(at.y) }
  }

  return (
    <div
      data-hit
      data-keep
      style={boxPlace(area)}
      className="pointer-events-auto absolute z-[60] cursor-crosshair select-none"
      onPointerMove={(e) => setCursor(pointFromEvent(e))}
      onPointerLeave={() => setCursor(null)}
      onPointerDown={(e) => {
        if (e.button === 2) {
          e.preventDefault()
          e.stopPropagation()
          cancel()
          return
        }
        if (e.button !== 0) return
        e.preventDefault()
        e.stopPropagation()
        const at = pointFromEvent(e)
        const fn = request.onPick
        cancel()
        fn(at)
      }}
      onContextMenu={(e) => {
        e.preventDefault()
        e.stopPropagation()
        cancel()
      }}
    >
      <svg viewBox={boxSvg(area).viewBox} className="pointer-events-none absolute inset-0 h-full w-full overflow-visible">
        {request.origin && cursor && (
          <line
            x1={request.origin.x}
            y1={request.origin.y}
            x2={cursor.x}
            y2={cursor.y}
            strokeWidth={2}
            strokeDasharray="5 4"
            className="stroke-accent/90"
          />
        )}
        {request.origin && (
          <circle cx={request.origin.x} cy={request.origin.y} r={5} className="fill-accent/30 stroke-accent" strokeWidth={2} />
        )}
        {cursor && (
          <g transform={`translate(${cursor.x}, ${cursor.y})`}>
            <circle r={8} className="fill-accent/20 stroke-accent" strokeWidth={2} />
            <line x1={-12} y1={0} x2={12} y2={0} strokeWidth={1.5} className="stroke-accent" />
            <line x1={0} y1={-12} x2={0} y2={12} strokeWidth={1.5} className="stroke-accent" />
          </g>
        )}
      </svg>
    </div>
  )
}

/** Floating viewport banner shown while map point-picking is armed. */
export function MapPointPickBanner() {
  const request = useMapPointPick((s) => s.request)
  const cancel = useMapPointPick((s) => s.cancel)
  if (!request) return null

  return (
    <div className="pointer-events-auto absolute left-1/2 top-3 z-[70] flex -translate-x-1/2 items-center gap-2 border border-accent bg-panel/95 px-3 py-1.5 font-ui text-[11.5px] text-ink shadow-md">
      <Crosshair className="h-3.5 w-3.5 shrink-0 text-accent" />
      <span>
        Click on the map to set <strong className="text-accent">{request.label}</strong>
      </span>
      <span className="text-[10.5px] text-faint">· Esc to cancel</span>
      <Button size="sm" variant="ghost" icon={<X className="h-3 w-3" />} onClick={cancel}>
        Cancel
      </Button>
    </div>
  )
}
