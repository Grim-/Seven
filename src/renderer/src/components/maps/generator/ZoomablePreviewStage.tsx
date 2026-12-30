import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode, type RefObject } from 'react'
import { GripVertical, Maximize2, Play, Square } from 'lucide-react'
import { cn } from '../../../lib/cn'
import { Button } from '../../ui'

interface Camera {
  x: number
  y: number
  zoom: number
}

const MIN_ZOOM = 0.5
const MAX_ZOOM = 12

/**
 * Full-bleed interactive zoomable & pannable map preview stage (reusing MapGeneratorSlateBody's cursor-centered
 * wheel zoom and drag-to-pan camera model), with optional lockstep Before/After split divider and slot for
 * floating overlay HUD panels on top.
 */
export function ZoomablePreviewStage({
  afterCanvasRef,
  beforeCanvasRef,
  compare = false,
  running = false,
  stale = false,
  issue,
  onStop,
  onRun,
  children
}: {
  afterCanvasRef: RefObject<HTMLCanvasElement | null>
  beforeCanvasRef?: RefObject<HTMLCanvasElement | null>
  compare?: boolean
  running?: boolean
  stale?: boolean
  issue?: string
  onStop?: () => void
  onRun?: () => void
  children?: ReactNode
}) {
  const [viewport, setViewport] = useState<HTMLDivElement | null>(null)
  const [cam, setCam] = useState<Camera>({ x: 0, y: 0, zoom: 1 })
  const [panning, setPanning] = useState(false)
  const [splitPct, setSplitPct] = useState(50)
  const panOrigin = useRef<{ x: number; y: number; cx: number; cy: number } | null>(null)

  const resetView = useCallback(() => setCam({ x: 0, y: 0, zoom: 1 }), [])

  useEffect(() => {
    const vp = viewport
    if (!vp) return
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      const rect = vp.getBoundingClientRect()
      const cx = e.clientX - (rect.left + rect.width / 2)
      const cy = e.clientY - (rect.top + rect.height / 2)
      const factor = e.deltaY < 0 ? 1.15 : 1 / 1.15
      setCam((prev) => {
        const nextZoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, prev.zoom * factor))
        const ratio = nextZoom / prev.zoom
        return {
          x: cx - (cx - prev.x) * ratio,
          y: cy - (cy - prev.y) * ratio,
          zoom: nextZoom
        }
      })
    }
    vp.addEventListener('wheel', onWheel, { passive: false })
    return () => vp.removeEventListener('wheel', onWheel)
  }, [viewport])

  const startPan = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.button !== 1) return
    e.preventDefault()
    e.currentTarget.setPointerCapture(e.pointerId)
    setPanning(true)
    panOrigin.current = { x: e.clientX, y: e.clientY, cx: cam.x, cy: cam.y }
  }

  const movePan = (e: ReactPointerEvent<HTMLDivElement>) => {
    const orig = panOrigin.current
    if (!orig) return
    setCam((prev) => ({ ...prev, x: orig.cx + (e.clientX - orig.x), y: orig.cy + (e.clientY - orig.y) }))
  }

  const endPan = () => {
    panOrigin.current = null
    setPanning(false)
  }

  const dragSplit = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!viewport || e.button !== 0) return
    e.preventDefault()
    e.stopPropagation()
    const update = (clientX: number) => {
      const r = viewport.getBoundingClientRect()
      if (r.width <= 0) return
      setSplitPct(Math.max(4, Math.min(96, ((clientX - r.left) / r.width) * 100)))
    }
    update(e.clientX)
    const onMove = (ev: PointerEvent) => update(ev.clientX)
    const onUp = () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
  }

  const transformStyle = {
    transform: `translate(${cam.x}px, ${cam.y}px) scale(${cam.zoom})`,
    transformOrigin: 'center center'
  }

  return (
    <div className="relative flex min-h-0 flex-1 overflow-hidden bg-bg">
      {/* Full-bleed interactive zoomable & pannable preview canvas */}
      <div
        ref={setViewport}
        onPointerDown={startPan}
        onPointerMove={movePan}
        onPointerUp={endPan}
        onPointerCancel={endPan}
        onDoubleClick={resetView}
        className={cn(
          'absolute inset-0 select-none overflow-hidden',
          panning ? 'cursor-grabbing' : 'cursor-grab'
        )}
      >
        {issue ? (
          <div className="flex h-full w-full items-center justify-center px-4 text-center text-[11px] text-alert">
            {issue}
          </div>
        ) : (
          <>
            {/* After / Generated layer */}
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-2" style={transformStyle}>
              <canvas ref={afterCanvasRef} className="max-h-full max-w-full object-contain [image-rendering:pixelated]" />
            </div>

            {/* Before layer clipped to viewport split so pan & zoom stay in 100% lockstep */}
            {compare && beforeCanvasRef && (
              <div
                className="pointer-events-none absolute inset-0 overflow-hidden"
                style={{ clipPath: `inset(0 ${100 - splitPct}% 0 0)` }}
              >
                <div className="absolute inset-0 flex items-center justify-center p-2" style={transformStyle}>
                  <canvas ref={beforeCanvasRef} className="max-h-full max-w-full object-contain [image-rendering:pixelated]" />
                </div>
              </div>
            )}

            {/* Draggable vertical Before/After divider */}
            {compare && (
              <div
                onPointerDown={dragSplit}
                style={{ left: `${splitPct}%` }}
                className="group absolute inset-y-0 z-10 -ml-2.5 flex w-5 cursor-ew-resize items-center justify-center"
                title="Drag to compare Before / After"
              >
                <div className="h-full w-0.5 bg-accent/90 shadow-[0_0_8px_color-mix(in_srgb,var(--color-accent)_60%,transparent)]" />
                <div className="absolute flex h-7 w-4 items-center justify-center border border-accent bg-panel/90 text-accent shadow-sm group-hover:scale-110 transition-transform">
                  <GripVertical className="h-3 w-3" />
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* Minimal floating top-left Before/After badges when comparing */}
      {compare && !issue && (
        <>
          <span className="pointer-events-none absolute left-2 top-2 z-10 border border-line/50 tone-panel-80 px-1.5 py-0.5 font-label text-[9px] caps-8 text-dim backdrop-blur-sm">
            Before
          </span>
          <span className="pointer-events-none absolute left-16 top-2 z-10 border border-accent/55 tone-panel-80 px-1.5 py-0.5 font-label text-[9px] caps-8 text-accent backdrop-blur-sm">
            After
          </span>
        </>
      )}

      {/* Minimal floating top-right zoom / fit / run HUD */}
      <div className="absolute right-2 top-2 z-10 flex items-center gap-1 border border-line/55 tone-panel-80 px-1.5 py-0.5 backdrop-blur-sm">
        {running && onStop ? (
          <Button size="sm" variant="danger" icon={<Square className="h-2.5 w-2.5" />} onClick={onStop}>
            Stop
          </Button>
        ) : stale && onRun ? (
          <Button size="sm" variant="secondary" icon={<Play className="h-2.5 w-2.5" />} onClick={onRun}>
            Run
          </Button>
        ) : (
          <span className="px-1 font-data text-[9.5px] text-dim">{issue ? 'Issue' : 'Ready'}</span>
        )}
        <span className="h-3 w-px bg-line/40" />
        <span className="px-1 font-data text-[9.5px] tabular-nums text-dim">{Math.round(cam.zoom * 100)}%</span>
        <button
          type="button"
          onClick={resetView}
          title="Fit preview (or double-click)"
          className="flex h-5 w-5 items-center justify-center text-dim hover:text-accent cursor-pointer"
        >
          <Maximize2 className="h-3 w-3" />
        </button>
      </div>

      {/* Floating overlays (e.g. translucent resizable properties HUD) */}
      {children}
    </div>
  )
}
