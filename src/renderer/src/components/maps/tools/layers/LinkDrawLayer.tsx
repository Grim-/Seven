import { useEffect, useId, useRef } from 'react'
import type { Point } from '@shared/shapes'
import { toast } from '../../../../store/toasts'
import type { ToolProps } from '../../../canvasEditor/toolRegistry'
import { boxSvg } from '../../../space/boxFrame'
import type { MapToolContext } from '../MapTool'
import { useToolSurface } from '../ToolSurface'

export interface LinkToolOptions {
  /** Active source prop/trigger key (`prop:<id>` or `trigger:<id>`), or `null` when picking a source. */
  from: string | null
}

const DRAG_SLOP = 6

function wireCurve(a: Point, b: Point): string {
  const mx = (a.x + b.x) / 2
  const my = Math.min(a.y, b.y) - Math.min(72, Math.hypot(b.x - a.x, b.y - a.y) * 0.2)
  return `M ${a.x} ${a.y} Q ${mx} ${my} ${b.x} ${b.y}`
}

/**
 * Live rubber-band wire layer for `LinkTool` (shared by Map Studio and World Studio):
 * - Click a source prop/trigger, then click a destination prop/trigger — OR drag directly from source to destination.
 * - Rubber-band wire and target snap ring update imperatively on the SVG DOM (`0` React re-renders per `pointermove`).
 * - Right-click drops an active drag or clears `opts.from`; a second Right-click leaves `LinkTool`.
 */
export function LinkDrawLayer({ ctx, opts, setOpts }: ToolProps<MapToolContext, LinkToolOptions>) {
  const surface = useToolSurface(ctx)
  const markerId = useId()
  const zoom = ctx.zoom || 1
  const dragRef = useRef<{ fromKey: string; startScreen: Point; dragged: boolean } | null>(null)
  const pointerRef = useRef<Point | null>(null)
  const pathRef = useRef<SVGPathElement>(null)
  const sourceDotRef = useRef<SVGCircleElement>(null)
  const targetRingRef = useRef<SVGCircleElement>(null)
  const latest = useRef({ ctx, opts, setOpts })
  latest.current = { ctx, opts, setOpts }

  const syncWire = (hoverPt: Point | null) => {
    const { ctx: now, opts: nowOpts } = latest.current
    const activeFrom = dragRef.current?.fromKey ?? nowOpts.from
    const fromCenter = activeFrom ? now.linkCenter(activeFrom) : null
    const hovered = hoverPt ? now.linkThingAt(hoverPt) : null

    if (sourceDotRef.current) {
      if (fromCenter) {
        sourceDotRef.current.style.display = ''
        sourceDotRef.current.setAttribute('cx', String(fromCenter.x))
        sourceDotRef.current.setAttribute('cy', String(fromCenter.y))
      } else {
        sourceDotRef.current.style.display = 'none'
      }
    }

    if (targetRingRef.current) {
      if (hovered && hovered.key !== activeFrom) {
        targetRingRef.current.style.display = ''
        targetRingRef.current.setAttribute('cx', String(hovered.center.x))
        targetRingRef.current.setAttribute('cy', String(hovered.center.y))
      } else {
        targetRingRef.current.style.display = 'none'
      }
    }

    if (pathRef.current) {
      const endPt = hovered && hovered.key !== activeFrom ? hovered.center : hoverPt
      if (fromCenter && endPt) {
        pathRef.current.style.display = ''
        pathRef.current.setAttribute('d', wireCurve(fromCenter, endPt))
      } else {
        pathRef.current.style.display = 'none'
      }
    }

    if (hoverPt) {
      const text = hovered
        ? activeFrom && hovered.key !== activeFrom
          ? `${now.linkName(activeFrom)} → ${hovered.label}`
          : hovered.label
        : activeFrom
          ? `From ${now.linkName(activeFrom)} → pick target`
          : undefined
      surface.cursor.badge(text, hoverPt.x, hoverPt.y - 10)
    } else {
      surface.cursor.badge(undefined, 0, 0)
    }
  }

  useEffect(() => {
    syncWire(pointerRef.current)
  }, [opts.from])

  return surface.render(
    {
      dropGesture: () => {
        if (!dragRef.current) return false
        dragRef.current = null
        syncWire(pointerRef.current)
        return true
      },
      down: (e, { point }) => {
        pointerRef.current = point
        const { ctx: now, opts: nowOpts, setOpts: patch } = latest.current
        const hit = now.linkThingAt(point)
        if (!hit) {
          toast.info('Pick a prop or trigger', 'Signal wires connect props and trigger zones.')
          return
        }
        if (nowOpts.from) {
          if (hit.key === nowOpts.from) {
            toast.info('Pick a different target', 'Choose another prop or trigger to connect to.')
            return
          }
          const from = nowOpts.from
          patch({ from: null })
          now.openWire(from, hit.key)
          return
        }
        e.currentTarget.setPointerCapture(e.pointerId)
        dragRef.current = { fromKey: hit.key, startScreen: { x: e.clientX, y: e.clientY }, dragged: false }
        patch({ from: hit.key })
        syncWire(point)
      },
      move: (e, { point }) => {
        pointerRef.current = point
        const d = dragRef.current
        if (d && !d.dragged && Math.hypot(e.clientX - d.startScreen.x, e.clientY - d.startScreen.y) > DRAG_SLOP) {
          d.dragged = true
        }
        syncWire(point)
      },
      up: (_e, { point }) => {
        const d = dragRef.current
        dragRef.current = null
        if (!d || !d.dragged) {
          syncWire(point)
          return
        }
        const { ctx: now, setOpts: patch } = latest.current
        const target = now.linkThingAt(point)
        if (target && target.key !== d.fromKey) {
          patch({ from: null })
          now.openWire(d.fromKey, target.key)
        }
        syncWire(point)
      },
      leave: () => {
        pointerRef.current = null
        syncWire(null)
      }
    },
    'border-accent bg-accent/15',
    <svg {...boxSvg(surface.captureArea)} className="pointer-events-none absolute max-w-none overflow-visible" fill="none">
      <defs>
        <marker id={markerId} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
          <path d="M 0 1.5 L 10 5 L 0 8.5 z" className="fill-accent" />
        </marker>
      </defs>
      <circle
        ref={sourceDotRef}
        style={{ display: 'none' }}
        r={7 / zoom}
        className="fill-accent/25 stroke-accent"
        strokeWidth={2 / zoom}
      />
      <circle
        ref={targetRingRef}
        style={{ display: 'none' }}
        r={11 / zoom}
        className="fill-tint-cyan/20 stroke-tint-cyan"
        strokeWidth={2.25 / zoom}
      />
      <path
        ref={pathRef}
        style={{ display: 'none' }}
        className="stroke-accent"
        strokeWidth={2.25 / zoom}
        strokeDasharray={`${6 / zoom} ${4 / zoom}`}
        markerEnd={`url(#${markerId})`}
      />
    </svg>
  )
}
