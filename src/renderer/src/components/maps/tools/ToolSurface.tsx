import { useEffect, useMemo, useRef, type PointerEvent, type ReactNode } from 'react'
import { mapBounds, type MapSpace } from '@shared/maps'
import type { Bounds, Point } from '@shared/shapes'
import { swallowNextContextMenu } from '../../../lib/contextMenuSwallow'
import { PAN_HOLD_KEY, useKeyHeld } from '../../../store/keybinds'
import { boxPlace, spotOver } from '../../space/boxFrame'
import { useViewArea } from '../../space/viewZoom'
import { coalescedEventsOf } from './StrokeSession'

/** How big (map pixels, each way) the preview canvas is, which follows the pointer: never the map's size. */
const PREVIEW_PX = 2048

export interface SurfaceSpot {
  col: number
  row: number
  point: Point
}

export interface SurfaceHandlers {
  down?(e: PointerEvent<HTMLDivElement>, at: SurfaceSpot): void
  move?(e: PointerEvent<HTMLDivElement>, at: SurfaceSpot, coalesced: readonly SurfaceSpot[]): void
  up?(e: PointerEvent<HTMLDivElement>, at: SurfaceSpot): void
  leave?(): void
  /** Drops a gesture in progress; true if there was one (so right-click doesn't also let go of what the tool holds). */
  dropGesture?(): boolean
  /** The wheel over the surface; true when the tool used it (so the canvas doesn't also zoom). */
  wheel?(e: WheelEvent): boolean
}

/** What a tool layer's surface needs from its editor. */
export interface ToolSurfaceHost {
  map: MapSpace
  zoom: number
  /** Right-click with no gesture in progress: the active tool lets go of what it holds (it stays active). */
  letGo(): void
  /** Stacking class for the layer over the editor's other canvas layers. */
  layerClass?: string
}

/**
 * The surface a tool layer sits on: map coordinates, Space or middle-drag passing through to pan,
 * right-click dropping the gesture or letting go of what the tool holds, a bounded preview canvas, a cursor box with a badge,
 * and what the tool holds following the pointer,
 * all updated without React renders while the pointer moves. It covers what is on screen (`area`), padded generously past
 * the viewport step and map's edge so fast pans never clip hits and maps grow seamlessly to hold what is put there.
 */
export function useToolSurface({ map, letGo, layerClass = 'z-10' }: ToolSurfaceHost) {
  const viewArea: Bounds = useViewArea() ?? mapBounds(map)
  const area = useMemo<Bounds>(() => {
    const pad = Math.max(PREVIEW_PX, viewArea.w, viewArea.h)
    return { x: viewArea.x - pad, y: viewArea.y - pad, w: viewArea.w + pad * 2, h: viewArea.h + pad * 2 }
  }, [viewArea.x, viewArea.y, viewArea.w, viewArea.h])
  const previewCanvasRef = useRef<HTMLCanvasElement>(null)
  const rootRef = useRef<HTMLDivElement>(null)
  const handlersRef = useRef<SurfaceHandlers>({})
  // Bound natively: React's wheel listener is passive, and the canvas under it zooms unless the tool takes the wheel.
  useEffect(() => {
    const root = rootRef.current
    if (!root) return
    const onWheel = (e: WheelEvent) => {
      if (!handlersRef.current.wheel?.(e)) return
      e.preventDefault()
      e.stopPropagation()
    }
    root.addEventListener('wheel', onWheel, { passive: false })
    return () => root.removeEventListener('wheel', onWheel)
  }, [])
  const cursorBoxRef = useRef<HTMLDivElement>(null)
  const badgeRef = useRef<HTMLDivElement>(null)
  const heldRef = useRef<HTMLDivElement>(null)
  const originRef = useRef<Point>({ x: 0, y: 0 })
  const middlePanRef = useRef(false)
  const tileW = map.tile.w
  const tileH = map.tile.h

  const hideOverlays = () => {
    if (cursorBoxRef.current) cursorBoxRef.current.style.opacity = '0'
    if (badgeRef.current) badgeRef.current.style.opacity = '0'
    if (heldRef.current) heldRef.current.style.opacity = '0'
    previewCanvasRef.current?.getContext('2d')?.clearRect(0, 0, PREVIEW_PX, PREVIEW_PX)
  }

  const spaceDownRef = useKeyHeld(PAN_HOLD_KEY, (panHeld) => {
    const root = rootRef.current
    if (root) root.style.cursor = panHeld ? 'grab' : ''
    if (panHeld) hideOverlays()
  })

  const pointToSpot = (x: number, y: number): SurfaceSpot => ({
    col: Math.floor(x / tileW),
    row: Math.floor(y / tileH),
    point: { x: Math.round(x), y: Math.round(y) }
  })

  const spotOf = (e: PointerEvent<HTMLDivElement>): SurfaceSpot => {
    const { x, y } = spotOver(e.currentTarget, area, e)
    return pointToSpot(x, y)
  }

  const spotsOf = (e: PointerEvent<HTMLDivElement>): SurfaceSpot[] => {
    const el = e.currentTarget
    return coalescedEventsOf(e).map((sample) => {
      const { x, y } = spotOver(el, area, sample)
      return pointToSpot(x, y)
    })
  }

  const preview = {
    width: PREVIEW_PX,
    height: PREVIEW_PX,
    origin: originRef,
    context(): CanvasRenderingContext2D | null {
      return previewCanvasRef.current?.getContext('2d') ?? null
    },
    /** Moves the bounded preview canvas to sit around a map point. */
    around(centerX: number, centerY: number): void {
      const canvas = previewCanvasRef.current
      if (!canvas) return
      const ox = Math.floor((centerX - PREVIEW_PX / 2) / tileW) * tileW
      const oy = Math.floor((centerY - PREVIEW_PX / 2) / tileH) * tileH
      originRef.current = { x: ox, y: oy }
      canvas.style.transform = `translate3d(${ox}px, ${oy}px, 0)`
    },
    clear(): void {
      const canvas = previewCanvasRef.current
      canvas?.getContext('2d')?.clearRect(0, 0, canvas.width, canvas.height)
    }
  }

  const cursor = {
    /** Shows the cursor box over a map rectangle, with its corners shaped by `shape`. */
    box(left: number, top: number, width: number, height: number, shape: { borderRadius: string; clipPath: string; borderWidth?: string }): void {
      const box = cursorBoxRef.current
      if (!box) return
      box.style.opacity = '1'
      box.style.transform = `translate3d(${left}px, ${top}px, 0)`
      box.style.width = `${width}px`
      box.style.height = `${height}px`
      box.style.borderRadius = shape.borderRadius
      box.style.clipPath = shape.clipPath
      box.style.borderWidth = shape.borderWidth ?? ''
    },
    hide(): void {
      if (cursorBoxRef.current) cursorBoxRef.current.style.opacity = '0'
    },
    /** Shows a short readout above a map point, or hides it with no text. */
    badge(text: string | undefined, x: number, y: number): void {
      const badge = badgeRef.current
      if (!badge) return
      if (!text) {
        badge.style.opacity = '0'
        return
      }
      badge.textContent = text
      badge.style.opacity = '1'
      badge.style.transform = `translate3d(${x}px, ${Math.max(viewArea.y + 4, y - 24)}px, 0)`
    }
  }

  /**
   * The tool layer's surface. `held` is what the tool holds (a prop's picture), drawn at the pointer (or snapped spot
   * when `heldSpot` overrides it).
   */
  const render = (handlers: SurfaceHandlers, cursorClass: string, children?: ReactNode, held?: ReactNode, heldPoint?: (spot: SurfaceSpot, e: PointerEvent<HTMLDivElement>) => Point) => {
    handlersRef.current = handlers
    const cancel = () => {
      if (handlers.dropGesture?.()) {
        swallowNextContextMenu()
        preview.clear()
        return
      }
      letGo()
    }
    const follow = (point: Point | null) => {
      const box = heldRef.current
      if (!box) return
      box.style.opacity = point ? '0.7' : '0'
      if (point) box.style.transform = `translate3d(${point.x}px, ${point.y}px, 0)`
    }
    return (
      <div
        ref={rootRef}
        onPointerDown={(e) => {
          if (e.button === 1 || (e.button === 0 && spaceDownRef.current)) {
            if (e.button === 1) middlePanRef.current = true
            if (rootRef.current) rootRef.current.style.cursor = 'grabbing'
            hideOverlays()
            return
          }
          if (e.button === 2) {
            e.preventDefault()
            e.stopPropagation()
            cancel()
            return
          }
          if (e.button !== 0) return
          e.stopPropagation()
          handlers.down?.(e, spotOf(e))
        }}
        onPointerMove={(e) => {
          // A right-click while the left button is held arrives as a move (pointer events chord buttons), not a down.
          if (e.button === 2 && (e.buttons & 2) !== 0) {
            e.stopPropagation()
            cancel()
            return
          }
          if ((e.buttons & 4) === 0) middlePanRef.current = false
          if (spaceDownRef.current || middlePanRef.current) {
            hideOverlays()
            return
          }
          const coalesced = spotsOf(e)
          const spot = coalesced[coalesced.length - 1] ?? spotOf(e)
          follow(heldPoint ? heldPoint(spot, e) : spot.point)
          handlers.move?.(e, spot, coalesced)
        }}
        onPointerUp={(e) => {
          if (e.button === 1 || spaceDownRef.current) {
            middlePanRef.current = false
            if (rootRef.current) rootRef.current.style.cursor = spaceDownRef.current ? 'grab' : ''
            return
          }
          if (e.button === 0) handlers.up?.(e, spotOf(e))
        }}
        onPointerLeave={() => {
          middlePanRef.current = false
          follow(null)
          handlers.leave?.()
        }}
        onContextMenuCapture={(e) => {
          e.preventDefault()
          e.stopPropagation()
        }}
        className={`absolute cursor-crosshair select-none touch-none ${layerClass}`}
        style={boxPlace(area)}
      >
        <div className="absolute" style={{ left: -area.x, top: -area.y }}>
          <canvas
            ref={previewCanvasRef}
            width={PREVIEW_PX}
            height={PREVIEW_PX}
            className="pointer-events-none absolute left-0 top-0 max-w-none [image-rendering:pixelated] will-change-transform"
          />
          <div
            ref={cursorBoxRef}
            className={`pointer-events-none absolute left-0 top-0 border-2 will-change-transform ${cursorClass}`}
            style={{ opacity: 0, width: tileW, height: tileH }}
          />
          <div
            ref={badgeRef}
            className="pointer-events-none absolute left-0 top-0 whitespace-nowrap border border-accent/70 tone-panel-95 px-1.5 py-0.5 font-data text-[10px] font-bold text-ink shadow-md will-change-transform"
            style={{ opacity: 0 }}
          />
          {held && (
            <div ref={heldRef} className="pointer-events-none absolute left-0 top-0 w-max will-change-transform" style={{ opacity: 0 }}>
              {held}
            </div>
          )}
          {children}
        </div>
      </div>
    )
  }

  return { tileW, tileH, area: viewArea, captureArea: area, preview, cursor, follow: (pt: Point | null) => {
    const box = heldRef.current
    if (!box) return
    box.style.opacity = pt ? '0.7' : '0'
    if (pt) box.style.transform = `translate3d(${pt.x}px, ${pt.y}px, 0)`
  }, render }
}
