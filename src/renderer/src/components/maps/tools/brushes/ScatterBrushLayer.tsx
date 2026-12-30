import { useRef, useState } from 'react'
import type { Point } from '@shared/shapes'
import { rgba } from '../../../../lib/cssColors'
import { useRoleColours } from '../../../../lib/skins/useRoleColours'
import type { ToolProps } from '../../../canvasEditor/toolRegistry'
import { stepPointsAlong } from '../StrokeSession'
import { useStrokeSession } from '../useStrokeSession'
import { useToolSurface, type SurfaceSpot } from '../ToolSurface'
import type { MapToolContext } from '../MapTool'
import { rollMix } from './MapBrush'
import {
  boxScatterPoints,
  lineScatterPoints,
  scatterRand,
  type ScatterBrush,
  type ScatterBrushOptions,
  type ScatterPlaced,
  type ScatterPlaceMode,
  type ScatterSpot
} from './ScatterBrush'
import { useBrushControls } from './useBrushControls'

const ROUND = { borderRadius: '9999px', clipPath: 'none' }
const SQUARE = { borderRadius: '0px', clipPath: 'none' }
/** Most tries to fit another spot in the circle per segment step. */
const FILL_TRIES = 140
/** Map pixels a click may move and still drop just one. */
const CLICK_SLOP = 6

interface Stroke {
  placeMode: ScatterPlaceMode
  seed: number
  erasing: boolean
  /** Ctrl+Shift: erases only what the brush holds. */
  onlyHeld: boolean
  startRaw: Point
  startSnap: Point
  last: Point
  /** Moved past a click's slop: the stroke fills the brush along interpolated segments. */
  dragged: boolean
  spots: ScatterSpot[]
  gone: Map<string, Point>
  placed: ScatterPlaced[]
}

/**
 * A scatter brush on the canvas (`scatter`, `line`, or `box` placement mode):
 * - Hover shows its brush outline, pivot-centered held ghost (snapped when Grid is ON, `Alt` inverts), and blocked squares.
 * - Dragging previews rolled items locally at `requestAnimationFrame` cadence with zero full-studio React renders
 *   or `HeldMap` diffs mid-drag, and commits **1 atomic undo step** on release.
 * - Right-click mid-stroke drops the transient buffer instantaneously.
 */
export function ScatterBrushLayer<Opts extends ScatterBrushOptions, Ctx extends MapToolContext>({
  brush,
  ...props
}: ToolProps<Ctx, Opts> & { brush: ScatterBrush<Opts, Ctx> }) {
  const { ctx, opts } = props
  const { colours } = useRoleColours()
  const surface = useToolSurface(ctx)
  const { preview, cursor, tileW } = surface
  const controls = useBrushControls(brush, props)
  const stroke = useRef<Stroke | null>(null)
  const [liveSpots, setLiveSpots] = useState<ScatterSpot[]>([])
  const lineElRef = useRef<SVGLineElement>(null)
  const session = useStrokeSession()
  const latest = useRef(props)
  latest.current = props

  const placeModeNow = (): ScatterPlaceMode => latest.current.opts.placeMode ?? 'scatter'

  const singleHeldValue = (): string | null => {
    const m = latest.current.opts.mix
    return m.length === 1 && m[0] ? m[0].value : null
  }

  const snappedAt = (raw: Point, altHeld: boolean): Point =>
    brush.snapPoint(latest.current.ctx, latest.current.opts, singleHeldValue(), raw, altHeld)

  const clearLineGuide = () => {
    const el = lineElRef.current
    if (!el) return
    el.style.opacity = '0'
  }

  const showLineGuide = (a: Point, b: Point) => {
    const el = lineElRef.current
    if (!el) return
    el.setAttribute('x1', String(a.x))
    el.setAttribute('y1', String(a.y))
    el.setAttribute('x2', String(b.x))
    el.setAttribute('y2', String(b.y))
    el.style.opacity = '1'
  }

  const radius = () => (latest.current.opts.size * tileW) / 2
  const borderPx = Math.max(2, Math.round(2 / Math.max(0.05, ctx.zoom)))

  const showHoverCursor = (at: Point) => {
    if (placeModeNow() === 'scatter') {
      const r = radius()
      cursor.box(at.x - r, at.y - r, r * 2, r * 2, ROUND)
      return
    }
    cursor.box(at.x - tileW / 2, at.y - tileW / 2, tileW, tileW, SQUARE)
  }

  /** Draws the squares the one held thing would block at `at` while hovering. */
  const showBlocks = (at: Point) => {
    const { ctx: now, opts: nowOpts } = latest.current
    const only = singleHeldValue()
    preview.around(at.x, at.y)
    preview.clear()
    const draw = preview.context()
    if (!draw || !only) return
    const { w, h } = now.map.tile
    draw.fillStyle = rgba(colours.alert, 0.25)
    draw.strokeStyle = rgba(colours.alert, 0.8)
    draw.lineWidth = 1
    for (const { col, row } of brush.blocks(now, nowOpts, only, at)) {
      const x = col * w - preview.origin.current.x
      const y = row * h - preview.origin.current.y
      draw.fillRect(x, y, w, h)
      draw.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1)
    }
  }

  /** Draws crisp alert marks over items slated for removal during a Shift+Drag erase stroke. */
  const showEraseMarks = (s: Stroke, center: Point) => {
    preview.around(center.x, center.y)
    preview.clear()
    const draw = preview.context()
    if (!draw || !s.gone.size) return
    const markR = Math.max(10, tileW * 0.45)
    draw.fillStyle = rgba(colours.alert, 0.28)
    draw.strokeStyle = colours.alert
    draw.lineWidth = 2
    for (const pt of s.gone.values()) {
      const x = pt.x - preview.origin.current.x
      const y = pt.y - preview.origin.current.y
      if (x + markR < 0 || y + markR < 0 || x - markR >= preview.width || y - markR >= preview.height) continue
      draw.beginPath()
      draw.arc(x, y, markR, 0, Math.PI * 2)
      draw.fill()
      draw.stroke()
    }
  }

  const readout = (at: Point) => {
    const adjust = controls.adjusting()
    const s = stroke.current
    const text = adjust
      ? adjust.readout(latest.current.opts)
      : s
        ? s.erasing
          ? `${s.gone.size} erased`
          : s.placeMode === 'line'
            ? `${s.spots.length} in row`
            : s.placeMode === 'box'
              ? `${s.spots.length} in box`
              : `${s.spots.length}`
        : undefined
    const yOffset = !s || s.placeMode === 'scatter' ? radius() : tileW / 2
    cursor.badge(text, at.x, at.y - yOffset)
  }

  const markErasedAt = (s: Stroke, at: Point): boolean => {
    const r = radius()
    const held = new Set(latest.current.opts.mix.map((m) => m.value))
    let added = false
    for (const p of s.placed) {
      if (s.gone.has(p.key) || Math.hypot(p.at.x - at.x, p.at.y - at.y) > r) continue
      if (s.onlyHeld && (p.value === null || !held.has(p.value))) continue
      s.gone.set(p.key, p.at)
      added = true
    }
    return added
  }

  const markErasedInBox = (s: Stroke, a: Point, b: Point): void => {
    const minX = Math.min(a.x, b.x)
    const maxX = Math.max(a.x, b.x)
    const minY = Math.min(a.y, b.y)
    const maxY = Math.max(a.y, b.y)
    const held = new Set(latest.current.opts.mix.map((m) => m.value))
    s.gone.clear()
    for (const p of s.placed) {
      if (p.at.x < minX || p.at.x > maxX || p.at.y < minY || p.at.y > maxY) continue
      if (s.onlyHeld && (p.value === null || !held.has(p.value))) continue
      s.gone.set(p.key, p.at)
    }
  }

  /** Fills the circle around `at` with spots respecting `spacing` from every spot of the stroke. */
  const sampleCircleAt = (s: Stroke, at: Point): boolean => {
    const { opts: nowOpts } = latest.current
    const { mix, spacing } = nowOpts
    const r = radius()
    const apart = Math.max(4, spacing * tileW)
    const tries = Math.min(FILL_TRIES, Math.ceil(((Math.PI * r * r) / (apart * apart)) * 2))
    let added = false
    for (let i = 0; i < tries; i++) {
      const turn = Math.random() * Math.PI * 2
      const reach = r * Math.sqrt(Math.random())
      const pt = { x: Math.round(at.x + Math.cos(turn) * reach), y: Math.round(at.y + Math.sin(turn) * reach) }
      if (s.spots.some((o) => Math.hypot(o.at.x - pt.x, o.at.y - pt.y) < apart)) continue
      const value = rollMix(mix, Math.random())
      if (!value) break
      s.spots.push(brush.rollSpot(nowOpts, value, pt))
      added = true
    }
    return added
  }

  const rebuildLineSpots = (s: Stroke, endSnap: Point) => {
    const { opts: nowOpts } = latest.current
    const stepPx = Math.max(6, nowOpts.spacing * tileW)
    const { points, angleDeg } = lineScatterPoints(s.startSnap, endSnap, stepPx)
    const next: ScatterSpot[] = []
    for (let i = 0; i < points.length; i++) {
      const value = rollMix(nowOpts.mix, scatterRand(i, 3, s.seed))
      if (!value) break
      next.push(brush.rollSpot(nowOpts, value, points[i]!, (salt) => scatterRand(i, salt, s.seed), angleDeg))
    }
    s.spots = next
  }

  const rebuildBoxSpots = (s: Stroke, endSnap: Point, altHeld: boolean) => {
    const { ctx: nowCtx, opts: nowOpts } = latest.current
    const stepPx = Math.max(6, nowOpts.spacing * tileW)
    const gridded = altHeld ? !nowCtx.gridSnap : nowCtx.gridSnap
    const points = boxScatterPoints(s.startSnap, endSnap, stepPx, gridded, s.seed)
    const next: ScatterSpot[] = []
    for (let i = 0; i < points.length; i++) {
      const value = rollMix(nowOpts.mix, scatterRand(i, 5, s.seed))
      if (!value) break
      next.push(brush.rollSpot(nowOpts, value, points[i]!, (salt) => scatterRand(i, salt, s.seed)))
    }
    s.spots = next
  }

  const schedulePreviewSync = () => {
    session.schedule(() => {
      const s = stroke.current
      if (!s) return
      if (!s.erasing) setLiveSpots([...s.spots])
    })
  }

  const mix = opts.mix
  const held = mix.length === 1 && mix[0] ? brush.held(ctx, opts, mix[0].value) : null

  return (
    <>
      {surface.render(
        {
          dropGesture: () =>
            controls.dropGesture(() => {
              const s = stroke.current
              if (!s) return false
              stroke.current = null
              void session.abort()
              setLiveSpots([])
              clearLineGuide()
              preview.clear()
              cursor.badge(undefined, 0, 0)
              return true
            }),
          wheel: (e) => controls.wheel(e),
          down: (e, { point }) => {
            if (controls.down(e)) return
            const erasing = e.shiftKey
            if (!erasing && latest.current.opts.mix.length === 0) return
            e.currentTarget.setPointerCapture(e.pointerId)
            session.begin()
            const mode = placeModeNow()
            const startSnap = erasing ? point : snappedAt(point, e.altKey)
            const seed = (Math.random() * 0x7fffffff) | 0
            preview.around(startSnap.x, startSnap.y)
            preview.clear()
            clearLineGuide()
            const s: Stroke = {
              placeMode: mode,
              seed,
              erasing,
              onlyHeld: erasing && (e.ctrlKey || e.metaKey),
              startRaw: point,
              startSnap,
              last: startSnap,
              dragged: false,
              spots: [],
              gone: new Map(),
              placed: erasing ? brush.placed(latest.current.ctx) : []
            }
            stroke.current = s
            if (erasing) {
              if (mode === 'box') {
                markErasedInBox(s, point, point)
                cursor.box(point.x, point.y, 1, 1, { ...SQUARE, borderWidth: `${borderPx}px` })
              } else if (markErasedAt(s, point)) {
                showEraseMarks(s, point)
              }
            } else {
              const value = rollMix(latest.current.opts.mix, scatterRand(0, 3, seed))
              if (value) {
                const first = brush.rollSpot(latest.current.opts, value, startSnap, (salt) => scatterRand(0, salt, seed))
                s.spots.push(first)
                setLiveSpots([first])
              }
            }
            readout(startSnap)
          },
          move: (e, { point }, coalesced: readonly SurfaceSpot[]) => {
            const s = stroke.current
            if (!s) {
              const hoverPt = snappedAt(point, e.altKey)
              showHoverCursor(hoverPt)
              if (!controls.move(e)) showBlocks(hoverPt)
              readout(hoverPt)
              return
            }
            if (controls.move(e)) return

            if (s.placeMode === 'line' && !s.erasing) {
              const endSnap = snappedAt(point, e.altKey)
              showLineGuide(s.startSnap, endSnap)
              cursor.hide()
              rebuildLineSpots(s, endSnap)
              schedulePreviewSync()
              readout(endSnap)
              return
            }

            if (s.placeMode === 'box') {
              const endPt = s.erasing ? point : snappedAt(point, e.altKey)
              const left = Math.min(s.startSnap.x, endPt.x)
              const top = Math.min(s.startSnap.y, endPt.y)
              const w = Math.max(2, Math.abs(endPt.x - s.startSnap.x))
              const h = Math.max(2, Math.abs(endPt.y - s.startSnap.y))
              cursor.box(left, top, w, h, { ...SQUARE, borderWidth: `${borderPx}px` })
              if (s.erasing) {
                markErasedInBox(s, s.startRaw, point)
                showEraseMarks(s, { x: left + w / 2, y: top + h / 2 })
              } else {
                rebuildBoxSpots(s, endPt, e.altKey)
                schedulePreviewSync()
              }
              readout(endPt)
              return
            }

            // Freehand scatter (or Shift circle-erase in scatter/line modes)
            showHoverCursor(point)
            const stepPx = Math.max(4, Math.min(radius(), (latest.current.opts.spacing * tileW) / 2))
            let changed = false
            for (const sample of coalesced) {
              if (!s.dragged && Math.hypot(sample.point.x - s.startRaw.x, sample.point.y - s.startRaw.y) <= CLICK_SLOP) continue
              s.dragged = true
              for (const stepPt of stepPointsAlong(s.last, sample.point, stepPx)) {
                if (s.erasing) {
                  if (markErasedAt(s, stepPt)) changed = true
                } else if (sampleCircleAt(s, stepPt)) {
                  changed = true
                }
                s.last = stepPt
              }
            }
            if (changed) {
              if (s.erasing) showEraseMarks(s, point)
              else schedulePreviewSync()
            }
            readout(point)
          },
          up: (_e, { point }) => {
            if (controls.up()) return readout(point)
            const s = stroke.current
            stroke.current = null
            void session.finish()
            setLiveSpots([])
            clearLineGuide()
            preview.clear()
            cursor.badge(undefined, 0, 0)
            if (!s) return
            const { ctx: now, opts: nowOpts } = latest.current
            if (s.erasing) {
              if (s.gone.size > 0) now.removeThings([...s.gone.keys()], false)
            } else if (s.spots.length > 0) {
              brush.place(now, nowOpts, s.spots, false)
            }
          },
          leave: () => {
            cursor.hide()
            cursor.badge(undefined, 0, 0)
            if (!stroke.current) preview.clear()
          }
        },
        stroke.current?.erasing ? 'border-alert bg-alert/15' : 'border-accent bg-accent/10',
        <>
          <svg className="pointer-events-none absolute left-0 top-0 overflow-visible" width={1} height={1}>
            <line
              ref={lineElRef}
              x1={0}
              y1={0}
              x2={0}
              y2={0}
              strokeWidth={borderPx}
              strokeDasharray={`${borderPx * 3} ${borderPx * 2}`}
              className="stroke-accent"
              style={{ opacity: 0 }}
            />
          </svg>
          {liveSpots.map((spot, idx) => (
            <div
              key={idx}
              style={{ transform: `translate3d(${spot.at.x}px, ${spot.at.y}px, 0)`, opacity: 0.82 }}
              className="pointer-events-none absolute left-0 top-0 w-max"
            >
              {brush.preview(ctx, opts, spot)}
            </div>
          ))}
        </>,
        liveSpots.length === 0 ? held : undefined,
        (spot, e) => (stroke.current ? spot.point : snappedAt(spot.point, e.altKey))
      )}
      {controls.palette}
    </>
  )
}
