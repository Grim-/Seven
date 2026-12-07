import { useEffect, useRef, type ComponentType } from 'react'
import {
  Activity,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Crosshair,
  Lock,
  RotateCcw,
  ZoomIn,
  ZoomOut
} from 'lucide-react'
import {
  isDefaultStageCamera,
  STAGE_CAMERA_MOTIONS,
  STAGE_CAMERA_PRESETS,
  type StageCamera,
  type StageCameraMotion
} from '@shared/stageCamera'
import { cn } from '../../lib/cn'
import { AssetMedia } from '../pictures/AssetMedia'
import { Slider } from '../ui'

const MOTION_ICONS: Record<StageCameraMotion, ComponentType<{ className?: string }>> = {
  none: Lock,
  zoom_in: ZoomIn,
  zoom_out: ZoomOut,
  pan_left: ArrowLeft,
  pan_right: ArrowRight,
  drift_up: ArrowUp,
  drift_down: ArrowDown,
  handheld: Activity
}

const EASE_PRESETS: readonly { label: string; ms: number }[] = [
  { label: 'Cut', ms: 0 },
  { label: 'Fast', ms: 260 },
  { label: 'Smooth', ms: 550 },
  { label: 'Slow', ms: 1200 }
]

/**
 * Shared Interactive Visual Camera Director (Storyboards, Beat Camera, Chat Backdrops, Play View).
 * Features a 16:9 drag-to-frame focal reticle, 1-click shot presets, zoom/tilt/glide controls,
 * and visual camera motion tiles — zero dropdowns!
 */
export function CameraDirectorPanel({
  value,
  backdropImage,
  onChange,
  compact = false,
  className
}: {
  value?: StageCamera | null
  backdropImage?: string | null
  onChange: (next: StageCamera | undefined) => void
  compact?: boolean
  className?: string
}) {
  const padRef = useRef<HTMLDivElement>(null)
  const fx = value?.focusX ?? 50
  const fy = value?.focusY ?? 50
  const zoom = value?.zoom ?? 1
  const tiltDeg = value?.tiltDeg ?? 0
  const motion: StageCameraMotion = value?.motion ?? 'none'
  const easeMs = value?.easeMs ?? 550
  const parallax = value?.parallax ?? true
  const isDefault = isDefaultStageCamera(value)

  const patch = (partial: Partial<StageCamera>) => {
    const next: StageCamera = {
      focusX: fx,
      focusY: fy,
      zoom,
      tiltDeg,
      motion,
      easeMs,
      parallax,
      ...partial
    }
    onChange(isDefaultStageCamera(next) ? undefined : next)
  }

  const updatePointFromClient = (clientX: number, clientY: number) => {
    const rect = padRef.current?.getBoundingClientRect()
    if (!rect || rect.width <= 0 || rect.height <= 0) return
    const nextX = Math.round(Math.max(0, Math.min(100, ((clientX - rect.left) / rect.width) * 100)))
    const nextY = Math.round(Math.max(0, Math.min(100, ((clientY - rect.top) / rect.height) * 100)))
    patch({
      focusX: nextX,
      focusY: nextY,
      zoom: zoom < 1.12 ? 1.25 : zoom
    })
  }

  const startDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return
    e.preventDefault()
    e.currentTarget.setPointerCapture(e.pointerId)
    updatePointFromClient(e.clientX, e.clientY)
  }

  const onDragMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!(e.buttons & 1)) return
    updatePointFromClient(e.clientX, e.clientY)
  }

  const zoomRef = useRef({ zoom, patch })
  zoomRef.current = { zoom, patch }

  useEffect(() => {
    const el = padRef.current
    if (!el) return
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      const delta = e.deltaY < 0 ? 0.1 : -0.1
      const nextZoom = Math.round(Math.max(1, Math.min(3, zoomRef.current.zoom + delta)) * 100) / 100
      zoomRef.current.patch({ zoom: nextZoom })
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [])

  // Visible crop box inside the 16:9 viewfinder reflecting current zoom + focus
  const boxW = Math.round((100 / Math.max(1, zoom)) * 10) / 10
  const boxH = boxW
  const boxLeft = Math.max(0, Math.min(100 - boxW, fx - (fx * boxW) / 100))
  const boxTop = Math.max(0, Math.min(100 - boxH, fy - (fy * boxH) / 100))

  return (
    <div className={cn('flex flex-col gap-2.5', className)}>
      {/* Top Viewfinder + Sliders Row */}
      <div className={cn('grid gap-2.5', compact ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-[190px_1fr]')}>
        {/* Interactive 16:9 Drag-to-Frame Viewfinder Reticle */}
        <div className="flex flex-col gap-1">
          <div className="flex items-center justify-between">
            <span className="font-label text-[9.5px] font-bold caps-8 text-dim">Frame &amp; Focal Point</span>
            {!isDefault && (
              <button
                type="button"
                onClick={() => onChange(undefined)}
                className="inline-flex items-center gap-1 font-ui text-[10px] font-semibold text-dim hover:text-accent cursor-pointer"
              >
                <RotateCcw className="h-2.5 w-2.5" /> Reset
              </button>
            )}
          </div>
          <div
            ref={padRef}
            onPointerDown={startDrag}
            onPointerMove={onDragMove}
            title="Click or drag to aim camera focal point · Scroll to zoom"
            className="relative aspect-video w-full select-none overflow-hidden border border-line/60 bg-bg cursor-crosshair"
          >
            {backdropImage && (
              <AssetMedia id={backdropImage} className="pointer-events-none h-full w-full object-cover opacity-55" />
            )}
            {/* Rule-of-thirds guides */}
            <div className="pointer-events-none absolute inset-y-0 left-1/3 w-[1px] bg-line/30" />
            <div className="pointer-events-none absolute inset-y-0 left-2/3 w-[1px] bg-line/30" />
            <div className="pointer-events-none absolute inset-x-0 top-1/3 h-[1px] bg-line/30" />
            <div className="pointer-events-none absolute inset-x-0 top-2/3 h-[1px] bg-line/30" />

            {/* Framed Crop Rectangle */}
            <div
              className="pointer-events-none absolute border border-accent/85 bg-accent/8 transition-all duration-100"
              style={{
                left: `${boxLeft}%`,
                top: `${boxTop}%`,
                width: `${boxW}%`,
                height: `${boxH}%`,
                transform: tiltDeg ? `rotate(${tiltDeg}deg)` : undefined
              }}
            />

            {/* Focal Crosshair */}
            <div
              className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 text-accent"
              style={{ left: `${fx}%`, top: `${fy}%` }}
            >
              <Crosshair className="h-4 w-4 drop-shadow-sm" />
            </div>

            <span className="pointer-events-none absolute bottom-1 right-1.5 font-data text-[9px] font-bold text-ink tone-panel-80 px-1">
              {zoom.toFixed(2)}× {tiltDeg ? `· ${tiltDeg > 0 ? `+${tiltDeg}` : tiltDeg}°` : ''}
            </span>
          </div>
        </div>

        {/* Zoom, Tilt & Glide Speed Controls */}
        <div className="flex flex-col justify-between gap-2">
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center gap-2">
              <span className="w-11 font-ui text-[10.5px] text-dim shrink-0">Zoom</span>
              <Slider
                value={Math.round(zoom * 100)}
                onChange={(v) => patch({ zoom: Math.round(v) / 100 })}
                min={100}
                max={300}
                step={5}
              />
              <span className="w-10 text-right font-data text-[10.5px] text-ink shrink-0">{zoom.toFixed(2)}×</span>
            </div>

            <div className="flex items-center gap-2">
              <span className="w-11 font-ui text-[10.5px] text-dim shrink-0">Tilt</span>
              <Slider
                value={Math.round(tiltDeg * 2)}
                onChange={(v) => patch({ tiltDeg: Math.round(v) / 2 })}
                min={-24}
                max={24}
              />
              <span className="w-10 text-right font-data text-[10.5px] text-ink shrink-0">
                {tiltDeg > 0 ? `+${tiltDeg}°` : `${tiltDeg}°`}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-1.5 border-t border-line/35 pt-1.5">
            <span className="font-ui text-[10.5px] text-dim">Glide</span>
            <div className="inline-flex items-center gap-1">
              {EASE_PRESETS.map((p) => (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => patch({ easeMs: p.ms })}
                  className={cn(
                    'border px-1.5 py-0.5 font-ui text-[10px] font-semibold cursor-pointer',
                    easeMs === p.ms
                      ? 'border-accent bg-accent/15 text-accent'
                      : 'border-line/45 text-dim hover:text-ink'
                  )}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          <label className="flex items-center gap-2 font-ui text-[10.5px] text-dim cursor-pointer">
            <input
              type="checkbox"
              checked={parallax}
              onChange={(e) => patch({ parallax: e.target.checked })}
            />
            2.5D depth parallax across stage layers
          </label>
        </div>
      </div>

      {/* 1-Click Shot Presets */}
      <div className="flex flex-col gap-1">
        <span className="font-label text-[9.5px] font-bold caps-8 text-dim">Shot Presets</span>
        <div className="grid grid-cols-2 gap-1 sm:grid-cols-4">
          {STAGE_CAMERA_PRESETS.map((preset) => {
            const p = preset.camera
            const active =
              Math.abs((p.focusX ?? 50) - fx) < 2 &&
              Math.abs((p.focusY ?? 50) - fy) < 2 &&
              Math.abs((p.zoom ?? 1) - zoom) < 0.06 &&
              Math.abs((p.tiltDeg ?? 0) - tiltDeg) < 0.5 &&
              (p.motion ?? 'none') === motion
            return (
              <button
                key={preset.id}
                type="button"
                title={preset.description}
                onClick={() =>
                  onChange(isDefaultStageCamera(preset.camera) ? undefined : { ...preset.camera })
                }
                className={cn(
                  'border px-2 py-1 text-left font-ui text-[10.5px] font-semibold transition-colors cursor-pointer',
                  active
                    ? 'border-accent bg-accent/15 text-ink'
                    : 'border-line/45 tone-well-60 text-dim hover:border-line hover:text-ink'
                )}
              >
                {preset.label}
              </button>
            )
          })}
        </div>
      </div>

      {/* Continuous Camera Motion Tiles */}
      <div className="flex flex-col gap-1">
        <span className="font-label text-[9.5px] font-bold caps-8 text-dim">Continuous Motion</span>
        <div className="grid grid-cols-2 gap-1 sm:grid-cols-4">
          {STAGE_CAMERA_MOTIONS.map((m) => {
            const Icon = MOTION_ICONS[m.id]
            const active = motion === m.id
            return (
              <button
                key={m.id}
                type="button"
                title={m.description}
                onClick={() => patch({ motion: m.id })}
                className={cn(
                  'inline-flex items-center gap-1.5 border px-2 py-1 text-left font-ui text-[10.5px] font-semibold transition-colors cursor-pointer',
                  active
                    ? 'border-accent bg-accent/15 text-ink'
                    : 'border-line/45 tone-well-60 text-dim hover:border-line hover:text-ink'
                )}
              >
                <Icon className={cn('h-3 w-3 shrink-0', active ? 'text-accent' : 'text-dim')} />
                <span className="truncate">{m.label}</span>
              </button>
            )
          })}
        </div>
      </div>
    </div>
  )
}
