import type { CSSProperties } from 'react'
import { PICTURE_RENDERER, type Avatar } from '@shared/avatars'
import type { SettingValues } from '@shared/settingSpec'
import type { CharacterAvatarLook, CharacterPortraitCrop, CharacterSheet } from '@shared/types'
import { showName } from '@shared/ids'
import { LEAN_SETTING, MOTION_SETTING, SCAN_SETTING, TINT_SETTING } from '@shared/avatars/lookSettings'

export const SHEET_LOOK_DEFAULTS: SettingValues = Object.fromEntries(
  [MOTION_SETTING, LEAN_SETTING, TINT_SETTING, SCAN_SETTING].map((spec) => [spec.name, spec.default])
)

const DEFAULT_PICTURE_SETTINGS: SettingValues = { picture: '', ...SHEET_LOOK_DEFAULTS }

/**
 * Projects a `CharacterSheet` (base portrait, expressions, flips, non-destructive crops,
 * and `avatarLook` motion/pose/treatment stack) directly into a real Seven `Avatar`
 * so `LiveAvatar`, `TreatmentStackEditor`, `SettingControls`, and `StageTools` work natively.
 */
export function sheetToAvatar(sheet: CharacterSheet, activeCustomStateKey?: string | null): Avatar {
  const look: CharacterAvatarLook = sheet.avatarLook ?? {}
  const baseCrop = sheet.portraitCrop
  const baseSettings: SettingValues = {
    ...DEFAULT_PICTURE_SETTINGS,
    ...(look.settings ?? {}),
    picture: sheet.image ?? '',
    ...(sheet.portraitFlipX ? { flipX: true } : { flipX: false }),
    ...(sheet.portraitFlipY ? { flipY: true } : { flipY: false }),
    ...(baseCrop
      ? { focusX: baseCrop.focusX, focusY: baseCrop.focusY, cropZoom: baseCrop.zoom }
      : { focusX: 50, focusY: 50, cropZoom: 1 })
  }

  const poses: Record<string, SettingValues> = {}
  if (look.poses) {
    for (const [k, v] of Object.entries(look.poses)) {
      poses[k] = { ...v }
    }
  }
  if (sheet.expressions) {
    for (const [k, expr] of Object.entries(sheet.expressions)) {
      const prev = poses[k] ?? {}
      const crop = expr.crop ?? baseCrop
      poses[k] = {
        ...prev,
        picture: expr.assetId || sheet.image || '',
        flipX: expr.flipX ?? Boolean(sheet.portraitFlipX),
        flipY: expr.flipY ?? Boolean(sheet.portraitFlipY),
        ...(crop
          ? { focusX: crop.focusX, focusY: crop.focusY, cropZoom: crop.zoom }
          : { focusX: 50, focusY: 50, cropZoom: 1 })
      }
    }
  }

  // If previewing a custom expression key (e.g. "smirk" or "closeup"), project it onto base settings
  // so `LiveAvatar` renders that exact custom state with all live motions and treatments.
  let effectiveSettings = baseSettings
  if (activeCustomStateKey && activeCustomStateKey !== '__base__') {
    const customPose = poses[activeCustomStateKey]
    if (customPose) {
      effectiveSettings = { ...baseSettings, ...customPose }
    }
  }

  return {
    id: `sheet:${sheet.id}`,
    name: showName(sheet.title),
    description: '',
    renderer: PICTURE_RENDERER,
    settings: effectiveSettings,
    poses,
    ...(look.treatments?.length ? { treatments: look.treatments } : {}),
    createdAt: sheet.updatedAt,
    updatedAt: sheet.updatedAt
  }
}

/**
 * Returns CSS transform styling to apply a non-destructive `CharacterPortraitCrop` inside
 * an `overflow-hidden` frame, centering `(crop.focusX%, crop.focusY%)` at `crop.zoom` scale.
 */
export function portraitCropInnerStyle(crop?: CharacterPortraitCrop | null): CSSProperties | undefined {
  if (!crop) return undefined
  const z = Math.max(1, Math.min(6, crop.zoom))
  const tx = (50 - crop.focusX) * z
  const ty = (50 - crop.focusY) * z
  if (Math.abs(z - 1) < 0.005 && Math.abs(tx) < 0.05 && Math.abs(ty) < 0.05) return undefined
  return {
    transformOrigin: '50% 50%',
    transform: `translate(${tx.toFixed(2)}%, ${ty.toFixed(2)}%) scale(${z.toFixed(3)})`
  }
}

/**
 * Converts a live stage camera `(panX, panY, zoom)` relative to the portrait frame box `(boxW, boxH)`
 * into a persisted `CharacterPortraitCrop` with exact visual parity.
 */
export function stageCameraToPortraitCrop(
  panX: number,
  panY: number,
  zoom: number,
  boxW: number,
  boxH: number
): CharacterPortraitCrop {
  const safeZoom = Math.max(1, Math.min(6, Math.round(zoom * 100) / 100))
  const w = Math.max(1, boxW)
  const h = Math.max(1, boxH)
  const fx = Math.max(0, Math.min(100, 50 - (panX / (w * safeZoom)) * 100))
  const fy = Math.max(0, Math.min(100, 50 - (panY / (h * safeZoom)) * 100))
  return {
    focusX: Math.round(fx * 10) / 10,
    focusY: Math.round(fy * 10) / 10,
    zoom: safeZoom
  }
}

/**
 * Converts a saved `CharacterPortraitCrop` back into stage camera `(panX, panY, zoom)` for editing.
 */
export function portraitCropToStageCamera(
  crop: CharacterPortraitCrop | null | undefined,
  boxW: number,
  boxH: number
): { panX: number; panY: number; zoom: number } {
  if (!crop) return { panX: 0, panY: 0, zoom: 1 }
  const z = Math.max(1, Math.min(6, crop.zoom))
  return {
    panX: ((50 - crop.focusX) / 100) * boxW * z,
    panY: ((50 - crop.focusY) / 100) * boxH * z,
    zoom: z
  }
}
