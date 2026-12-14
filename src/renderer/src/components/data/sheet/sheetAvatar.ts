import type { CSSProperties } from 'react'
import {
  characterAvatarOf,
  framingToCssTransform,
  PICTURE_RENDERER,
  type Avatar
} from '@shared/avatars'
import { showName } from '@shared/ids'
import type { CharacterPortraitCrop, CharacterSheet } from '@shared/types'

/**
 * Resolves a `CharacterSheet` to its canonical `Avatar`.
 * Uses `sheet.avatar` (or linked `avatarRef`) when present, falling back cleanly to legacy sheet fields.
 * If the character has no avatar yet, returns a blank `picture` Avatar shell for editing in Studio.
 */
export function sheetToAvatar(
  sheet: CharacterSheet,
  activeCustomStateKey?: string | null,
  libraryAvatars?: readonly Avatar[]
): Avatar {
  const resolved = characterAvatarOf(sheet, libraryAvatars)
  const base: Avatar = resolved ?? {
    id: `sheet:${sheet.id}`,
    name: showName(sheet.title),
    description: '',
    renderer: PICTURE_RENDERER,
    settings: { picture: sheet.image ?? '', motion: 0, lean: 0, tint: 0.5, scan: 0, focusX: 50, focusY: 50, cropZoom: 1, flipX: false, flipY: false },
    poses: {},
    createdAt: sheet.updatedAt,
    updatedAt: sheet.updatedAt
  }

  if (activeCustomStateKey && activeCustomStateKey !== '__base__') {
    const customPose = base.poses[activeCustomStateKey]
    if (customPose) {
      return {
        ...base,
        settings: { ...base.settings, ...customPose }
      }
    }
  }
  return base
}

/**
 * Returns CSS transform styling to apply a non-destructive `CharacterPortraitCrop` inside
 * an `overflow-hidden` frame, delegating to the shared `framingToCssTransform` utility.
 */
export function portraitCropInnerStyle(crop?: CharacterPortraitCrop | null): CSSProperties | undefined {
  if (!crop) return undefined
  const transform = framingToCssTransform({
    focusX: crop.focusX,
    focusY: crop.focusY,
    cropZoom: crop.zoom,
    flipX: false,
    flipY: false
  })
  if (!transform) return undefined
  return {
    transformOrigin: '50% 50%',
    transform
  }
}
