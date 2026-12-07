import type { CSSProperties, ReactNode } from 'react'
import { resolveStageCamera, type StageCamera } from '@shared/stageCamera'
import { cn } from '../../lib/cn'

/**
 * Shared Stage Camera Rig used across Chat Backdrops, Play Scenes, and Storyboard Stages.
 *
 * - Smoothly interpolates static framing (`focusX`, `focusY`, `zoom`, `tiltDeg`) across beats
 *   and scenes over `easeMs`.
 * - Composes continuous camera drift/sway (`motion`) on an inner layer so static framing and
 *   continuous motion never fight each other.
 * - Publishes `--cam-dx`, `--cam-dy`, and `--cam-scale` CSS custom properties so depth layers
 *   (standees, foreground overlays) can optionally shift with subtle 2.5D parallax.
 */
export function StageCameraRig({
  camera,
  legacyMove,
  className,
  children
}: {
  camera?: StageCamera | null
  legacyMove?: string | null
  className?: string
  children: ReactNode
}) {
  const resolved = resolveStageCamera(camera, legacyMove)
  const fx = resolved?.focusX ?? 50
  const fy = resolved?.focusY ?? 50
  const baseZoom = resolved?.zoom ?? 1
  const tiltDeg = resolved?.tiltDeg ?? 0
  const motion = resolved?.motion ?? 'none'
  const easeMs = resolved?.easeMs ?? 550
  const parallax = resolved?.parallax ?? true

  // Overscan slightly whenever tilted so rotated corners never expose bare gaps.
  const tiltOverscan = tiltDeg !== 0 ? Math.abs(tiltDeg) * 0.018 : 0
  const effectiveZoom = Math.max(1, baseZoom + tiltOverscan)

  const dx = parallax ? ((50 - fx) * 0.08 * (effectiveZoom - 1)).toFixed(2) : '0'
  const dy = parallax ? ((50 - fy) * 0.08 * (effectiveZoom - 1)).toFixed(2) : '0'

  const outerStyle: CSSProperties = {
    transformOrigin: `${fx}% ${fy}%`,
    transform:
      effectiveZoom !== 1 || tiltDeg !== 0
        ? `scale(${effectiveZoom}) rotate(${tiltDeg}deg)`
        : undefined,
    transition: `transform ${easeMs}ms cubic-bezier(0.22, 1, 0.36, 1), transform-origin ${easeMs}ms cubic-bezier(0.22, 1, 0.36, 1)`,
    willChange: effectiveZoom !== 1 || tiltDeg !== 0 ? 'transform' : undefined,
    ['--cam-dx' as string]: `${dx}%`,
    ['--cam-dy' as string]: `${dy}%`,
    ['--cam-scale' as string]: String(effectiveZoom)
  }

  return (
    <div className={cn('relative h-full w-full overflow-hidden', className)}>
      <div className="absolute inset-0" style={outerStyle}>
        <div
          className={cn(
            'absolute inset-0',
            motion !== 'none' && `stage-cam stage-cam-${motion}`
          )}
        >
          {children}
        </div>
      </div>
    </div>
  )
}
