import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type MouseEvent, type PointerEvent, type ReactNode } from 'react'
import type { Bounds, Point, Size } from '@shared/shapes'
import { useViewPlace } from '../../lib/viewPlace'
import { cn } from '../../lib/cn'
import { frameDraws } from '../../game/map/FrameDraws'
import { PAN_HOLD_KEY, useKeyHeld } from '../../store/keybinds'
import { ZoomControls } from './ZoomControls'
import { ViewArea, ViewZoom } from './viewZoom'
import { ViewCamera, type View } from './ViewCamera'
import { easeOut, fitScale, fitView, heldInEdge, panSpeed, pinchedView, pinchOf, viewBetween, withinZoom, ZoomMotion, zoomOutgrown } from './viewMotion'

/** A move of a viewport's camera (see `focus`). */
export interface ViewFocus {
  at: Point
  seq: number
  size?: Size
  view?: View
}

interface Props {
  /** The box of what is shown, in its own pixels: what is fitted and holds the view back. The contents are drawn from 0,0, which it need not start at. */
  bounds: Bounds
  /**
   * What is shown, for a view that must not move when it grows: while this stays the same, a view never moved keeps the
   * fit it had. Unset, a view never moved is always fitted to `bounds`.
   */
  subject?: string
  place?: string
  controls?: boolean
  still?: boolean
  /** Increment `seq` to ease the camera to center `at` (map coordinates); with `size`, fitted to that box around it; with `view`, back to that view exactly. */
  focus?: ViewFocus | null
  /** Steers the view from outside (keys, buttons, a minimap) and sets its zoom limits and edge. */
  camera?: ViewCamera
  /** A double-click on an empty spot zooms in on it. */
  zoomOnDoubleClick?: boolean
  onBlank?: (at: Point) => void
  onBlankMenu?: (e: MouseEvent, at: Point) => void
  onBoxSelect?: (from: Point, to: Point, add: boolean) => void
  /** A plain drag on an empty spot draws the selection box; otherwise only Shift-drag does. */
  dragSelects?: boolean
  /** Told the zoom once it rests, never while it moves, so what it draws again never holds a zoom up. */
  onZoom?: (scale: number) => void
  children: ReactNode
  className?: string
}

const STEP = 1.25
const SLOP = 3
/** How long the wheel rests before the zoom it reached is kept as the view's place. */
const WHEEL_REST_MS = 250
/** How long a jump eases. */
const FLY_MS = 320
/** How long the view takes to spring back inside the edge. */
const SETTLE_MS = 200
/** How quickly a let-go pan slows down (its time constant). */
const CARRY_MS = 325
/** A pan slower than this (pixels a millisecond) stops. */
const CARRY_MIN = 0.02
/** How far back a pan's moves count towards its speed when let go. */
const CARRY_SAMPLE_MS = 80
/** A double-click zooms in this much. */
const DOUBLE_CLICK_ZOOM = 2

/** The limits and edge of a viewport with no camera of its own. */
const PLAIN_CAMERA = new ViewCamera()

/** Quarter-screen stepped `ViewArea` key so `Viewport` commits React state only when crossing a step boundary. */
function stepAreaKey(view: View | null, frame: Size | null): string {
  if (!view || !frame) return ''
  const step = Math.max(frame.w, frame.h) / 4 / 2 ** Math.floor(Math.log2(view.scale))
  if (!step) return ''
  const left = Math.floor(-view.x / view.scale / step) * step
  const top = Math.floor(-view.y / view.scale / step) * step
  const across = Math.ceil(frame.w / view.scale / step + 1) * step
  const down = Math.ceil(frame.h / view.scale / step + 1) * step
  return `${step}|${left}|${top}|${across}|${down}`
}

/**
 * Pans (drag empty space, the middle button, or two fingers) and zooms (wheel or pinch, toward the pointer) what it
 * holds. Every motion moves `.space-content` directly, once a display frame, with `viewRef` as where it is now; what is
 * drawn in it is only rendered again when the view reaches a new part of the map, the zoom has outgrown the one it was
 * drawn for (`zoomOutgrown`), or the motion rests.
 */
export function Viewport({ bounds, subject, place, controls = true, still = false, focus = null, camera, zoomOnDoubleClick = false, onBlank, onBlankMenu, onBoxSelect, dragSelects = false, onZoom, children, className }: Props) {
  const box = useRef<HTMLDivElement>(null)
  const contentRef = useRef<HTMLDivElement>(null)
  const [frame, setFrame] = useState<Size | null>(null)
  const frameRef = useRef(frame)
  frameRef.current = frame
  const [saved, save] = useViewPlace<View | null>(`viewport.${place ?? ''}`, null)
  const [moved, setMoved] = useState<View | null>(place ? saved : null)
  const pan = useRef<{ start: { x: number; y: number }; origin: View; id: number; live: boolean; moves: { x: number; y: number; t: number }[] } | null>(null)
  const fitted = useRef({ subject, bounds })
  if (subject === undefined || subject !== fitted.current.subject) fitted.current = { subject, bounds }
  const steer = camera ?? PLAIN_CAMERA
  const steerRef = useRef(steer)
  steerRef.current = steer
  const boundsRef = useRef(bounds)
  boundsRef.current = bounds
  const motionToken = useRef({})
  const movingRef = useRef(false)
  const setMoving = (active: boolean) => {
    if (movingRef.current === active) return
    movingRef.current = active
    steerRef.current.setMoving(active)
    if (active) frameDraws.pauseBackground(motionToken.current)
    else {
      frameDraws.resumeBackground(motionToken.current)
      tellZoom()
    }
  }
  useEffect(
    () => () => {
      if (movingRef.current) {
        movingRef.current = false
        steerRef.current.setMoving(false)
        frameDraws.resumeBackground(motionToken.current)
      }
    },
    []
  )

  /** `next` zoomed out no further than the camera lets it: a fitted view of something big, or one kept from before. */
  const notTooFar = (next: View, f: Size): View =>
    withinZoom(next, { min: steer.limits(fitView(bounds, f), f).min, max: Number.POSITIVE_INFINITY }, { x: f.w / 2, y: f.h / 2 })
  const fit = frame ? notTooFar(fitView(fitted.current.bounds, frame), frame) : null
  const lastFocusSeq = useRef<number>(0)

  /** Computes the target view for `focus` synchronously so initial mount snaps before `areaReady` latches. */
  const resolveFocusView = (target: ViewFocus, f: Size, current: View | null): View => {
    if (target.view) return target.view
    const cur = current ?? fitView(bounds, f)
    const minComfortable = fit ? fit.scale * 1.15 : 1
    const nextScale = target.size ? fitScale(target.size, f) : Math.max(cur.scale, minComfortable)
    const raw = { scale: nextScale, x: f.w / 2 - target.at.x * nextScale, y: f.h / 2 - target.at.y * nextScale }
    const zoomed = withinZoom(raw, steer.limits(fitView(bounds, f), f), { x: f.w / 2, y: f.h / 2 })
    return steer.holdsEdge ? heldInEdge(zoomed, f, bounds, false) : zoomed
  }

  // If mounting with an initial `focus` before any user move, snap immediately on the first measured frame so
  // `MapLoadGate` sees the true landing viewport on Frame 1 (never a transient `fit` view followed by a 320ms fly).
  const initialFocusView =
    frame && focus && lastFocusSeq.current === 0 && !moved ? resolveFocusView(focus, frame, fit) : null

  const committedView = initialFocusView ?? (moved && frame ? notTooFar(moved, frame) : (moved ?? fit))
  // While the view moves, `liveRef` holds exactly where it is, so any render meanwhile (a box select, the parent's)
  // writes that rather than snapping back to `moved`.
  const liveRef = useRef<View | null>(null)
  const view = liveRef.current ?? committedView
  const viewRef = useRef<View | null>(view)
  viewRef.current = view
  const committedAreaKeyRef = useRef<string>(stepAreaKey(committedView, frame))
  committedAreaKeyRef.current = stepAreaKey(committedView, frame)
  /** The scale what is shown was last drawn for. */
  const drawnScaleRef = useRef(1)
  drawnScaleRef.current = committedView?.scale ?? 1

  const panned = useRef(false)
  const boxing = useRef<{ start: { x: number; y: number }; id: number; add: boolean } | null>(null)
  const pointers = useRef(new Map<number, Point>())
  const pinch = useRef<{ start: { gap: number; mid: Point }; origin: View } | null>(null)
  const [band, setBand] = useState<{ a: { x: number; y: number }; b: { x: number; y: number } } | null>(null)
  const panHeldRef = useKeyHeld(PAN_HOLD_KEY, (held) => {
    if (box.current && !still) box.current.style.cursor = held ? 'grab' : ''
  })
  const scale = committedView?.scale ?? 1
  const onZoomRef = useRef(onZoom)
  onZoomRef.current = onZoom

  // `onZoom` hears the zoom a frame after it rests, once for each zoom it rests at.
  const zoomTold = useRef<{ frame: number | null; scale: number | null }>({ frame: null, scale: null })
  const tellZoom = () => {
    const told = zoomTold.current
    if (told.frame !== null) cancelAnimationFrame(told.frame)
    told.frame = requestAnimationFrame(() => {
      told.frame = null
      const now = viewRef.current?.scale ?? 1
      if (movingRef.current || now === told.scale) return
      told.scale = now
      onZoomRef.current?.(now)
    })
  }
  useEffect(() => {
    if (!movingRef.current) tellZoom()
  }, [scale])
  useEffect(
    () => () => {
      if (zoomTold.current.frame !== null) cancelAnimationFrame(zoomTold.current.frame)
      zoomTold.current.frame = null
    },
    []
  )

  useEffect(() => {
    if (place && saved && !moved) setMoved(saved)
  }, [saved])

  // Apply the initial snapped focus into React state immediately in layout before `useEffect` (`MapAreaReadyReporter`).
  useLayoutEffect(() => {
    if (!initialFocusView || !focus) return
    lastFocusSeq.current = focus.seq
    setMoved(initialFocusView)
  }, [initialFocusView, focus])

  // Synchronously paint live transform onto `.space-content` after any React commit.
  useLayoutEffect(() => {
    const el = contentRef.current
    const v = viewRef.current
    if (!el || !v) return
    el.style.transform = `translate(${v.x}px, ${v.y}px) scale(${v.scale})`
  })

  /** Moves what is shown to `v` at once, and has it drawn again only when it shows a new part or its zoom has outgrown what was drawn. */
  const moveTo = (v: View) => {
    liveRef.current = v
    viewRef.current = v
    const el = contentRef.current
    if (el) el.style.transform = `translate(${v.x}px, ${v.y}px) scale(${v.scale})`
    steerRef.current.report()
    const areaKey = stepAreaKey(v, frameRef.current)
    if (areaKey === committedAreaKeyRef.current && !zoomOutgrown(drawnScaleRef.current, v.scale)) return
    committedAreaKeyRef.current = areaKey
    drawnScaleRef.current = v.scale
    setMoved(v)
  }

  // A hand's moves, however many the frame brings, move the view once a frame.
  const pendingRaf = useRef<number | null>(null)
  const cancelPendingFrame = () => {
    if (pendingRaf.current === null) return
    cancelAnimationFrame(pendingRaf.current)
    pendingRaf.current = null
  }
  useEffect(() => () => cancelPendingFrame(), [])
  const moveSoon = (next: View) => {
    liveRef.current = next
    viewRef.current = next
    pendingRaf.current ??= requestAnimationFrame(() => {
      pendingRaf.current = null
      if (viewRef.current) moveTo(viewRef.current)
    })
  }

  const commit = (next: View | null) => {
    cancelPendingFrame()
    liveRef.current = null
    viewRef.current = next
    setMoved(next)
    if (place) save(next)
  }

  // One motion at a time (a jump, a carry, a spring back), stopped by anything the hand does; the view it was going to is kept if it is cut short by closing.
  const motion = useRef<{ frame: number; keep: View | null } | null>(null)
  const stop = () => {
    if (motion.current) cancelAnimationFrame(motion.current.frame)
    motion.current = null
    // A zoom stopped part way is kept where it got to.
    if (zoomGoal.current) {
      zoomGoal.current = null
      restSoon()
    }
    if (!pan.current?.live && !pinch.current && !resting.current) setMoving(false)
  }
  useEffect(
    () => () => {
      const m = motion.current
      if (!m) return
      cancelAnimationFrame(m.frame)
      if (place) save(m.keep)
    },
    []
  )

  const middle = () => ({ x: (frameRef.current?.w ?? 0) / 2, y: (frameRef.current?.h ?? 0) / 2 })
  /** `next` inside the camera's zoom limits (about `about`) and, if it holds its edge, with its middle on what is shown. */
  const held = (next: View, about: Point = middle(), soft = false): View => {
    const f = frameRef.current
    if (!f) return next
    const b = boundsRef.current
    const zoomed = withinZoom(next, steerRef.current.limits(fitView(b, f), f), about)
    return steerRef.current.holdsEdge ? heldInEdge(zoomed, f, b, soft) : zoomed
  }
  /** Eases from the view now to `to` and keeps `keep` (the fitted view when null) once there. */
  const fly = (to: View, ms: number, keep: View | null) => {
    stop()
    const from = viewRef.current
    const f = frameRef.current
    if (!from || !f) return commit(keep)
    setMoving(true)
    const start = performance.now()
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / ms)
      moveTo(viewBetween(from, to, f, easeOut(t)))
      if (t < 1) motion.current = { frame: requestAnimationFrame(tick), keep }
      else {
        motion.current = null
        setMoving(false)
        commit(keep)
      }
    }
    motion.current = { frame: requestAnimationFrame(tick), keep }
  }
  /** Goes to `next`, held inside the limits and edge, at once or eased. */
  const settle = (next: View, ease: boolean) => {
    const target = held(next)
    if (!ease) {
      stop()
      return commit(target)
    }
    fly(target, FLY_MS, target)
  }
  /** Keeps `v`, springing back inside the edge first if it was pulled past it. */
  const settleEdge = (v: View | null) => {
    const f = frameRef.current
    if (!v || !f || !steerRef.current.holdsEdge) {
      setMoving(false)
      return commit(v)
    }
    const inside = heldInEdge(v, f, boundsRef.current)
    if (inside.x === v.x && inside.y === v.y) {
      setMoving(false)
      return commit(v)
    }
    fly(inside, SETTLE_MS, inside)
  }
  /** A let-go pan carrying on at `speed`, slowing until it stops. */
  const carry = (speed: Point) => {
    stop()
    setMoving(true)
    let v = speed
    let last = performance.now()
    const tick = (now: number) => {
      const dt = now - last
      last = now
      const cur = viewRef.current
      const f = frameRef.current
      if (!cur || !f) {
        motion.current = null
        setMoving(false)
        return
      }
      const next = held({ ...cur, x: cur.x + v.x * dt, y: cur.y + v.y * dt }, middle(), true)
      moveTo(next)
      const decay = Math.exp(-dt / CARRY_MS)
      v = { x: v.x * decay, y: v.y * decay }
      if (Math.hypot(v.x, v.y) >= CARRY_MIN) motion.current = { frame: requestAnimationFrame(tick), keep: next }
      else {
        motion.current = null
        settleEdge(next)
      }
    }
    motion.current = { frame: requestAnimationFrame(tick), keep: viewRef.current }
  }
  const fitAll = () => {
    const f = frameRef.current
    if (!f) return
    fitted.current = { subject, bounds }
    fly(notTooFar(fitView(bounds, f), f), FLY_MS, null)
  }

  const steering = useRef({ settle, fitAll })
  steering.current = { settle, fitAll }
  useEffect(() => {
    if (!camera) return
    return camera.attach({
      view: () => viewRef.current,
      frame: () => frameRef.current,
      go: (next, ease) => steering.current.settle(next, ease),
      fit: () => steering.current.fitAll()
    })
  }, [camera])
  useEffect(() => {
    camera?.report()
  }, [camera, committedView?.x, committedView?.y, committedView?.scale, frame?.w, frame?.h])

  useEffect(() => {
    if (!focus || !frame || focus.seq === lastFocusSeq.current) return
    const isInitial = lastFocusSeq.current === 0
    lastFocusSeq.current = focus.seq
    if (focus.view) {
      stop()
      return commit(focus.view)
    }
    settle(resolveFocusView(focus, frame, viewRef.current), !isInitial)
  }, [focus?.seq, frame])

  useEffect(() => {
    const el = box.current
    if (!el) return
    const observer = new ResizeObserver(() => setFrame({ w: el.clientWidth, h: el.clientHeight }))
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  // A zoom eases to where the wheel has turned it so far, and is drawn at its own size and kept once it rests.
  const zoomGoal = useRef<ZoomMotion | null>(null)
  const resting = useRef<{ timer: ReturnType<typeof setTimeout>; keep: () => void } | null>(null)
  const restSoon = () => {
    if (resting.current) clearTimeout(resting.current.timer)
    const keep = () => {
      resting.current = null
      const v = viewRef.current
      if (pan.current?.live || pinch.current || motion.current) return
      setMoving(false)
      commit(v)
    }
    resting.current = { timer: setTimeout(keep, WHEEL_REST_MS), keep }
  }
  useEffect(
    () => () => {
      const rest = resting.current
      if (!rest) return
      clearTimeout(rest.timer)
      rest.keep()
    },
    []
  )
  const zoomAt = (factor: number, at: { x: number; y: number }) => {
    const from = viewRef.current
    const f = frameRef.current
    if (!from || !f) return
    const { min, max } = steerRef.current.limits(fitView(boundsRef.current, f), f)
    const scale = Math.min(max, Math.max(min, (zoomGoal.current?.scale ?? from.scale) * factor))
    if (zoomGoal.current) return zoomGoal.current.to(scale, at)
    stop()
    setMoving(true)
    const zoom = new ZoomMotion(scale, at)
    zoomGoal.current = zoom
    const tick = (now: number) => {
      const next = zoom.step(now, viewRef.current ?? from, held)
      moveTo(next.view)
      if (!next.done) {
        motion.current = { frame: requestAnimationFrame(tick), keep: next.view }
        return
      }
      motion.current = null
      zoomGoal.current = null
      restSoon()
    }
    motion.current = { frame: requestAnimationFrame(tick), keep: from }
  }
  const zoomRef = useRef(zoomAt)
  zoomRef.current = zoomAt

  useEffect(() => {
    const el = box.current
    if (!el || still) return
    const wheel = (e: WheelEvent) => {
      e.preventDefault()
      const r = el.getBoundingClientRect()
      zoomRef.current(Math.exp(-e.deltaY * 0.0015), { x: e.clientX - r.left, y: e.clientY - r.top })
    }
    el.addEventListener('wheel', wheel, { passive: false })
    return () => el.removeEventListener('wheel', wheel)
  }, [still])

  const framePoint = (e: { clientX: number; clientY: number }) => {
    const r = box.current!.getBoundingClientRect()
    return { x: e.clientX - r.left, y: e.clientY - r.top }
  }
  const toMap = (p: { x: number; y: number }): Point => {
    const v = viewRef.current ?? { x: 0, y: 0, scale: 1 }
    return { x: (p.x - v.x) / v.scale, y: (p.y - v.y) / v.scale }
  }
  const twoFingers = (): [Point, Point] => {
    const [a, b] = [...pointers.current.values()]
    return [a, b]
  }
  const onDown = (e: PointerEvent) => {
    if (!still && e.pointerType === 'touch') pointers.current.set(e.pointerId, framePoint(e))
    const curView = viewRef.current
    if (pointers.current.size === 2 && curView) {
      stop()
      pan.current = null
      boxing.current = null
      setBand(null)
      setMoving(true)
      for (const id of pointers.current.keys()) box.current?.setPointerCapture(id)
      pinch.current = { start: pinchOf(...twoFingers()), origin: curView }
      return
    }
    if (e.button === 0 && !panHeldRef.current && (e.shiftKey || (dragSelects && blank(e))) && onBoxSelect && curView && !still) {
      const at = framePoint(e)
      boxing.current = { start: at, id: e.pointerId, add: e.ctrlKey || e.metaKey }
      box.current?.setPointerCapture(e.pointerId)
      setBand({ a: at, b: at })
      return
    }
    if ((e.button !== 0 && e.button !== 1) || !curView || still) return
    stop()
    if (box.current && (e.button === 1 || panHeldRef.current)) box.current.style.cursor = 'grabbing'
    pan.current = { start: { x: e.clientX, y: e.clientY }, origin: curView, id: e.pointerId, live: false, moves: [] }
  }
  const onMove = (e: PointerEvent) => {
    if (pointers.current.has(e.pointerId)) pointers.current.set(e.pointerId, framePoint(e))
    const p2 = pinch.current
    if (p2 && pointers.current.size >= 2) {
      const f = frameRef.current
      const now = pinchOf(...twoFingers())
      const next = f ? pinchedView(p2.origin, p2.start, now, steer.limits(fitView(bounds, f), f)) : p2.origin
      moveSoon(steer.holdsEdge && f ? heldInEdge(next, f, bounds, true) : next)
      return
    }
    if (boxing.current) {
      setBand({ a: boxing.current.start, b: framePoint(e) })
      return
    }
    const p = pan.current
    if (!p) return
    const dx = e.clientX - p.start.x
    const dy = e.clientY - p.start.y
    if (!p.live) {
      if (Math.hypot(dx, dy) < SLOP) return
      p.live = true
      setMoving(true)
      box.current?.setPointerCapture(p.id)
    }
    p.moves = [...p.moves.filter((m) => e.timeStamp - m.t <= CARRY_SAMPLE_MS), { x: e.clientX, y: e.clientY, t: e.timeStamp }]
    moveSoon(held({ ...p.origin, x: p.origin.x + dx, y: p.origin.y + dy }, middle(), true))
  }
  const onUp = (e: PointerEvent) => {
    pointers.current.delete(e.pointerId)
    if (box.current && !still) box.current.style.cursor = panHeldRef.current ? 'grab' : ''
    if (pinch.current) {
      if (pointers.current.size < 2) {
        pinch.current = null
        panned.current = true
        settleEdge(viewRef.current)
      }
      return
    }
    const b = boxing.current
    if (b) {
      boxing.current = null
      setBand(null)
      const end = framePoint(e)
      panned.current = Math.hypot(end.x - b.start.x, end.y - b.start.y) >= SLOP
      if (panned.current) onBoxSelect?.(toMap(b.start), toMap(end), b.add)
      return
    }
    const p = pan.current
    pan.current = null
    panned.current = Boolean(p?.live)
    if (!p?.live) return
    const recent = p.moves.filter((m) => e.timeStamp - m.t <= CARRY_SAMPLE_MS)
    const speed = panSpeed(recent)
    if (Math.hypot(speed.x, speed.y) >= CARRY_MIN) carry(speed)
    else settleEdge(viewRef.current)
  }
  const blank = (e: MouseEvent) => !(e.target as Element).closest('button, a, input, textarea, select, [data-layer], [data-hit]')
  const pointAt = (e: MouseEvent): Point => toMap(framePoint(e))
  const onClick = (e: MouseEvent) => {
    if (onBlank && !panned.current && blank(e)) onBlank(pointAt(e))
  }
  const onDoubleClick = (e: MouseEvent) => {
    const v = viewRef.current
    const f = frameRef.current
    if (!v || !f || still || !blank(e)) return
    const at = pointAt(e)
    const s = v.scale * DOUBLE_CLICK_ZOOM
    settle({ scale: s, x: f.w / 2 - at.x * s, y: f.h / 2 - at.y * s }, true)
  }
  const onMenu = (e: MouseEvent) => {
    if (onBlankMenu && blank(e)) onBlankMenu(e, pointAt(e))
  }

  // What is on screen, in the space's pixels, moved in steps of a quarter screen so panning redraws only now and then; the
  // step follows the zoom by halves and doubles only, so zooming changes it now and then too, not on every turn of the wheel.
  const step = committedView && frame ? Math.max(frame.w, frame.h) / 4 / 2 ** Math.floor(Math.log2(committedView.scale)) : 0
  const left = committedView && step ? Math.floor(-committedView.x / committedView.scale / step) * step : 0
  const top = committedView && step ? Math.floor(-committedView.y / committedView.scale / step) * step : 0
  const across = committedView && frame && step ? Math.ceil(frame.w / committedView.scale / step + 1) * step : 0
  const down = committedView && frame && step ? Math.ceil(frame.h / committedView.scale / step + 1) * step : 0
  const area = useMemo(() => (step ? { x: left, y: top, w: across, h: down } : null), [step, left, top, across, down])
  const style = view ? ({ transform: `translate(${view.x}px, ${view.y}px) scale(${view.scale})`, '--zoom': view.scale } as CSSProperties) : { visibility: 'hidden' as const }

  return (
    <div
      ref={box}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
      onClick={onClick}
      onDoubleClick={zoomOnDoubleClick ? onDoubleClick : undefined}
      onContextMenu={onMenu}
      className={cn('relative min-h-0 overflow-hidden touch:touch-none', className)}
    >
      <div ref={contentRef} className="space-content absolute left-0 top-0 origin-top-left" style={style}>
        <ViewZoom.Provider value={scale}>
          <ViewArea.Provider value={area}>{children}</ViewArea.Provider>
        </ViewZoom.Provider>
      </div>
      {band && (
        <div
          style={{ left: Math.min(band.a.x, band.b.x), top: Math.min(band.a.y, band.b.y), width: Math.abs(band.b.x - band.a.x), height: Math.abs(band.b.y - band.a.y) }}
          className="pointer-events-none absolute z-30 border border-accent bg-accent/10"
        />
      )}
      {controls && !still && <ZoomControls onIn={() => zoomAt(STEP, middle())} onOut={() => zoomAt(1 / STEP, middle())} onFit={fitAll} />}
    </div>
  )
}
