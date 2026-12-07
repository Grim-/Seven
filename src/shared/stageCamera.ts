export type StageCameraMotion =
  | 'none'
  | 'zoom_in'
  | 'zoom_out'
  | 'pan_left'
  | 'pan_right'
  | 'drift_up'
  | 'drift_down'
  | 'handheld'

export interface StageCamera {
  /** Focal anchor X in % (0..100, default 50). */
  focusX?: number
  /** Focal anchor Y in % (0..100, default 50). */
  focusY?: number
  /** Zoom scale (1.0 = full frame, up to 3.0 = tight face close-up). */
  zoom?: number
  /** Optional Dutch angle tilt in degrees (-12..12). */
  tiltDeg?: number
  /** Continuous camera drift/sway while holding the shot. */
  motion?: StageCameraMotion
  /** Smooth transition duration when gliding from the previous shot/beat's camera (ms, default 550). */
  easeMs?: number
  /** Optional subtle 2.5D depth parallax across backdrop/subject/overlay (default true). */
  parallax?: boolean
}

export interface StageCameraPreset {
  id: string
  label: string
  description: string
  camera: StageCamera
}

export const STAGE_CAMERA_MOTIONS: readonly {
  id: StageCameraMotion
  label: string
  description: string
}[] = [
  { id: 'none', label: 'Locked', description: 'Hold steady on the framed composition.' },
  { id: 'zoom_in', label: 'Push In', description: 'Slowly creep closer toward the focal point.' },
  { id: 'zoom_out', label: 'Pull Back', description: 'Gradually widen out to reveal the setting.' },
  { id: 'pan_left', label: 'Pan Left', description: 'Smooth horizontal sweep from right to left.' },
  { id: 'pan_right', label: 'Pan Right', description: 'Smooth horizontal sweep from left to right.' },
  { id: 'drift_up', label: 'Tilt Up', description: 'Slow vertical climb across tall vistas.' },
  { id: 'drift_down', label: 'Tilt Down', description: 'Slow vertical descent into the scene.' },
  { id: 'handheld', label: 'Handheld', description: 'Subtle organic breathing sway for tense moments.' }
]

export const STAGE_CAMERA_PRESETS: readonly StageCameraPreset[] = [
  {
    id: 'wide',
    label: 'Wide Shot',
    description: 'Full establishing frame with balanced composition.',
    camera: { focusX: 50, focusY: 50, zoom: 1, tiltDeg: 0, motion: 'none', easeMs: 550, parallax: true }
  },
  {
    id: 'medium',
    label: 'Medium',
    description: 'Closer conversational framing centered on the action.',
    camera: { focusX: 50, focusY: 46, zoom: 1.24, tiltDeg: 0, motion: 'none', easeMs: 550, parallax: true }
  },
  {
    id: 'closeup_left',
    label: 'Focus Left',
    description: 'Tight close-up on the left-side character face or landmark.',
    camera: { focusX: 19, focusY: 27, zoom: 1.85, tiltDeg: 0, motion: 'none', easeMs: 550, parallax: true }
  },
  {
    id: 'closeup_center',
    label: 'Close-Up',
    description: 'Intimate center close-up on the center character face.',
    camera: { focusX: 50, focusY: 26, zoom: 1.85, tiltDeg: 0, motion: 'none', easeMs: 550, parallax: true }
  },
  {
    id: 'closeup_right',
    label: 'Focus Right',
    description: 'Tight close-up on the right-side character face or landmark.',
    camera: { focusX: 81, focusY: 27, zoom: 1.85, tiltDeg: 0, motion: 'none', easeMs: 550, parallax: true }
  },
  {
    id: 'dutch_tension',
    label: 'Dutch Tilt',
    description: 'Unsettling off-kilter angle for suspense or confrontation.',
    camera: { focusX: 50, focusY: 48, zoom: 1.28, tiltDeg: -4.5, motion: 'handheld', easeMs: 480, parallax: true }
  },
  {
    id: 'slow_push',
    label: 'Slow Push',
    description: 'Cinematic steady push-in while holding the shot.',
    camera: { focusX: 50, focusY: 45, zoom: 1.08, tiltDeg: 0, motion: 'zoom_in', easeMs: 700, parallax: true }
  },
  {
    id: 'establishing_pan',
    label: 'Vista Pan',
    description: 'Sweeping establishing pan across a scenic backdrop.',
    camera: { focusX: 50, focusY: 50, zoom: 1.06, tiltDeg: 0, motion: 'pan_right', easeMs: 750, parallax: true }
  }
]

const VALID_MOTIONS = new Set<string>(STAGE_CAMERA_MOTIONS.map((m) => m.id))
const clamp = (n: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, n))
const round2 = (n: number): number => Math.round(n * 100) / 100

export function isDefaultStageCamera(camera?: StageCamera | null): boolean {
  if (!camera) return true
  const fx = camera.focusX ?? 50
  const fy = camera.focusY ?? 50
  const z = camera.zoom ?? 1
  const tilt = camera.tiltDeg ?? 0
  const motion = camera.motion ?? 'none'
  return (
    Math.abs(fx - 50) < 0.01 &&
    Math.abs(fy - 50) < 0.01 &&
    Math.abs(z - 1) < 0.01 &&
    Math.abs(tilt) < 0.01 &&
    motion === 'none'
  )
}

export function cleanStageCamera(raw: unknown): StageCamera | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined
  const v = raw as Record<string, unknown>
  const focusX = typeof v.focusX === 'number' && Number.isFinite(v.focusX) ? round2(clamp(v.focusX, 0, 100)) : undefined
  const focusY = typeof v.focusY === 'number' && Number.isFinite(v.focusY) ? round2(clamp(v.focusY, 0, 100)) : undefined
  const zoom = typeof v.zoom === 'number' && Number.isFinite(v.zoom) ? round2(clamp(v.zoom, 1, 3)) : undefined
  const tiltDeg =
    typeof v.tiltDeg === 'number' && Number.isFinite(v.tiltDeg) ? round2(clamp(v.tiltDeg, -12, 12)) : undefined
  const motionRaw = typeof v.motion === 'string' ? v.motion.trim().toLowerCase() : ''
  const motion: StageCameraMotion | undefined =
    motionRaw && VALID_MOTIONS.has(motionRaw) ? (motionRaw as StageCameraMotion) : undefined
  const easeMs =
    typeof v.easeMs === 'number' && Number.isFinite(v.easeMs) ? Math.round(clamp(v.easeMs, 0, 4000)) : undefined
  const parallax = typeof v.parallax === 'boolean' ? v.parallax : undefined

  const cleaned: StageCamera = {
    ...(focusX !== undefined ? { focusX } : {}),
    ...(focusY !== undefined ? { focusY } : {}),
    ...(zoom !== undefined ? { zoom } : {}),
    ...(tiltDeg !== undefined ? { tiltDeg } : {}),
    ...(motion !== undefined ? { motion } : {}),
    ...(easeMs !== undefined ? { easeMs } : {}),
    ...(parallax !== undefined ? { parallax } : {})
  }
  return Object.keys(cleaned).length ? cleaned : undefined
}

/**
 * Merges modern `StageCamera` with legacy `cameraMove` string seamlessly.
 * Returns null if neither specifies any camera framing or motion.
 */
export function resolveStageCamera(
  camera?: StageCamera | null,
  legacyMove?: string | null
): StageCamera | null {
  const cleanLegacy =
    typeof legacyMove === 'string' && legacyMove !== 'none' && VALID_MOTIONS.has(legacyMove)
      ? (legacyMove as StageCameraMotion)
      : undefined
  if (!camera && !cleanLegacy) return null
  return {
    focusX: camera?.focusX ?? 50,
    focusY: camera?.focusY ?? 50,
    zoom: camera?.zoom ?? 1,
    tiltDeg: camera?.tiltDeg ?? 0,
    motion: camera?.motion ?? cleanLegacy ?? 'none',
    easeMs: camera?.easeMs ?? 550,
    parallax: camera?.parallax ?? true
  }
}
