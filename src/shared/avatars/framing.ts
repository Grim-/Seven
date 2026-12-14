import type { SettingSpec, SettingValues } from '../settingSpec'
import { POSE_KEYS } from './basics'

export interface AvatarFraming {
  /** Horizontal focal point percentage (0 = left, 50 = center, 100 = right). */
  focusX: number
  /** Vertical focal point percentage (0 = top, 50 = center, 100 = bottom). */
  focusY: number
  /** Non-destructive crop zoom multiplier (1 = full, up to 6 = close-up). */
  cropZoom: number
  /** Mirror horizontally. */
  flipX: boolean
  /** Flip vertically. */
  flipY: boolean
}

export const DEFAULT_FRAMING: AvatarFraming = {
  focusX: 50,
  focusY: 50,
  cropZoom: 1,
  flipX: false,
  flipY: false
}

export const FOCUS_X_SETTING: SettingSpec = {
  name: 'focusX',
  label: 'Focus X (%)',
  type: 'range',
  group: 'framing',
  min: 0,
  max: 100,
  step: 0.5,
  default: 50
}

export const FOCUS_Y_SETTING: SettingSpec = {
  name: 'focusY',
  label: 'Focus Y (%)',
  type: 'range',
  group: 'framing',
  min: 0,
  max: 100,
  step: 0.5,
  default: 50
}

export const CROP_ZOOM_SETTING: SettingSpec = {
  name: 'cropZoom',
  label: 'Crop zoom',
  type: 'range',
  group: 'framing',
  min: 1,
  max: 6,
  step: 0.05,
  default: 1
}

export const FLIP_X_SETTING: SettingSpec = {
  name: 'flipX',
  label: 'Mirror X',
  type: 'toggle',
  group: 'framing',
  default: false
}

export const FLIP_Y_SETTING: SettingSpec = {
  name: 'flipY',
  label: 'Flip Y',
  type: 'toggle',
  group: 'framing',
  default: false
}

export const FRAMING_SPECS: SettingSpec[] = [
  FOCUS_X_SETTING,
  FOCUS_Y_SETTING,
  CROP_ZOOM_SETTING,
  FLIP_X_SETTING,
  FLIP_Y_SETTING
]

export const FRAMING_SETTING_NAMES: string[] = FRAMING_SPECS.map((s) => s.name)

export const FRAMING_PRESETS: Record<'full' | 'upper' | 'head', Pick<AvatarFraming, 'focusX' | 'focusY' | 'cropZoom'>> = {
  full: { focusX: 50, focusY: 50, cropZoom: 1 },
  upper: { focusX: 50, focusY: 28, cropZoom: 1.75 },
  head: { focusX: 50, focusY: 18, cropZoom: 2.8 }
}

const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v))
const round1 = (v: number): number => Math.round(v * 10) / 10
const round2 = (v: number): number => Math.round(v * 100) / 100

export function clampFraming(f: Partial<AvatarFraming>, fallback: AvatarFraming = DEFAULT_FRAMING): AvatarFraming {
  return {
    focusX: typeof f.focusX === 'number' && Number.isFinite(f.focusX) ? round1(clamp(f.focusX, 0, 100)) : fallback.focusX,
    focusY: typeof f.focusY === 'number' && Number.isFinite(f.focusY) ? round1(clamp(f.focusY, 0, 100)) : fallback.focusY,
    cropZoom: typeof f.cropZoom === 'number' && Number.isFinite(f.cropZoom) ? round2(clamp(f.cropZoom, 1, 6)) : fallback.cropZoom,
    flipX: typeof f.flipX === 'boolean' ? f.flipX : fallback.flipX,
    flipY: typeof f.flipY === 'boolean' ? f.flipY : fallback.flipY
  }
}

export function readAvatarFraming(values: SettingValues | undefined, fallback: AvatarFraming = DEFAULT_FRAMING): AvatarFraming {
  if (!values) return { ...fallback }
  return clampFraming(
    {
      focusX: typeof values.focusX === 'number' ? values.focusX : undefined,
      focusY: typeof values.focusY === 'number' ? values.focusY : undefined,
      cropZoom: typeof values.cropZoom === 'number' ? values.cropZoom : undefined,
      flipX: typeof values.flipX === 'boolean' ? values.flipX : undefined,
      flipY: typeof values.flipY === 'boolean' ? values.flipY : undefined
    },
    fallback
  )
}

export function hasNonDefaultCrop(f: Pick<AvatarFraming, 'focusX' | 'focusY' | 'cropZoom'>): boolean {
  return Math.abs(f.cropZoom - 1) > 0.005 || Math.abs(f.focusX - 50) > 0.1 || Math.abs(f.focusY - 50) > 0.1
}

/**
 * Computes the CSS transform string for a DOM-rendered avatar (e.g. SVG / ElementAvatar)
 * matching `MediaLayer.drawOne` on canvas: mirror around frame center, then center (focusX, focusY) at cropZoom.
 */
export function framingToCssTransform(f: AvatarFraming): string {
  const parts: string[] = []
  if (f.flipX || f.flipY) {
    parts.push(`scale(${f.flipX ? -1 : 1}, ${f.flipY ? -1 : 1})`)
  }
  const z = clamp(f.cropZoom, 1, 6)
  const tx = (50 - f.focusX) * z
  const ty = (50 - f.focusY) * z
  if (Math.abs(z - 1) > 0.005 || Math.abs(tx) > 0.05 || Math.abs(ty) > 0.05) {
    parts.push(`translate(${tx.toFixed(2)}%, ${ty.toFixed(2)}%) scale(${z.toFixed(3)})`)
  }
  return parts.join(' ')
}

/**
 * Applies a pointer drag delta `(dxPx, dyPx)` directly onto live framing inside a `(boxW, boxH)` portrait frame.
 * Accounts for horizontal/vertical flip so dragging always moves the image in the pointer's natural direction.
 */
export function panFramingByPixels(
  current: AvatarFraming,
  dxPx: number,
  dyPx: number,
  boxW: number,
  boxH: number
): AvatarFraming {
  const w = Math.max(1, boxW)
  const h = Math.max(1, boxH)
  const z = Math.max(1, current.cropZoom)
  const dirX = current.flipX ? -1 : 1
  const dirY = current.flipY ? -1 : 1
  return clampFraming({
    ...current,
    focusX: current.focusX - (dxPx * dirX) / (w * z) * 100,
    focusY: current.focusY - (dyPx * dirY) / (h * z) * 100
  })
}

/**
 * Zooms live framing toward a pointer offset `(offsetX, offsetY)` relative to frame center.
 */
export function zoomFramingAtPoint(
  current: AvatarFraming,
  factor: number,
  offsetX: number,
  offsetY: number,
  boxW: number,
  boxH: number
): AvatarFraming {
  const w = Math.max(1, boxW)
  const h = Math.max(1, boxH)
  const prevZ = clamp(current.cropZoom, 1, 6)
  const nextZ = round2(clamp(prevZ * factor, 1, 6))
  if (nextZ === prevZ) return current
  const dirX = current.flipX ? -1 : 1
  const dirY = current.flipY ? -1 : 1
  const relX = (offsetX * dirX) / w
  const relY = (offsetY * dirY) / h
  const deltaScale = 1 / prevZ - 1 / nextZ
  return clampFraming({
    ...current,
    cropZoom: nextZ,
    focusX: current.focusX + relX * deltaScale * 100,
    focusY: current.focusY + relY * deltaScale * 100
  })
}

const CUSTOM_STATE_RE = /^[a-z0-9][a-z0-9_-]{0,48}$/
const BUILTIN_POSE_SET = new Set<string>(POSE_KEYS)

/** Canonical state/pose key normalizer shared across Avatar storage, Studio, and Storyboards. */
export function normalizeStateKey(raw: string | null | undefined): string {
  if (typeof raw !== 'string') return ''
  return raw
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '_')
    .replace(/[^a-z0-9_-]/g, '')
    .slice(0, 49)
}

export function isValidStateKey(key: string): boolean {
  return BUILTIN_POSE_SET.has(key) || CUSTOM_STATE_RE.test(key)
}

/** Immutably updates or removes a single pose entry in a `Record<string, SettingValues>` map. */
export function withPose(
  poses: Record<string, SettingValues>,
  key: string,
  values: SettingValues
): Record<string, SettingValues> {
  if (Object.keys(values).length) return { ...poses, [key]: values }
  const { [key]: _gone, ...rest } = poses
  return rest
}
