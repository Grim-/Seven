import { showName } from '../ids'
import type { SettingValues } from '../settingSpec'
import type { AvatarRef, CharacterAvatarLook, CharacterExpressionMedia, CharacterPortraitCrop, CharacterSheet } from '../types'
import { avatarRendererInfo, cleanAvatar, type Avatar } from './registry'
import { DEFAULT_FRAMING, normalizeStateKey } from './framing'
import { PICTURE_RENDERER } from './picture'

export interface LegacyCharacterVisuals {
  id: string
  title: string
  image: string | null
  portraitFlipX?: boolean
  portraitFlipY?: boolean
  portraitCrop?: CharacterPortraitCrop
  expressions?: Record<string, CharacterExpressionMedia>
  avatarLook?: CharacterAvatarLook
  updatedAt?: number
}

/**
 * Cleans an embedded `Avatar` stored directly on a `CharacterSheet` or `WorldNpc`.
 * Returns `undefined` when invalid or missing a registered renderer.
 */
export function cleanEmbeddedAvatar(raw: unknown, fallbackId: string, fallbackName: string): Avatar | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined
  const r = raw as Partial<Avatar>
  const renderer = typeof r.renderer === 'string' && avatarRendererInfo(r.renderer) ? r.renderer : ''
  if (!renderer) return undefined
  const cleaned = cleanAvatar(
    {
      ...r,
      name: r.name || showName(fallbackName) || 'Character',
      renderer
    },
    null
  )
  const now = Date.now()
  return {
    ...cleaned,
    id: typeof r.id === 'string' && r.id.trim() ? r.id.trim() : `sheet:${fallbackId}`,
    createdAt: typeof r.createdAt === 'number' && Number.isFinite(r.createdAt) ? r.createdAt : now,
    updatedAt: typeof r.updatedAt === 'number' && Number.isFinite(r.updatedAt) ? r.updatedAt : now
  }
}

/**
 * Pure lossless conversion from legacy `CharacterSheet` / `WorldNpc` visual fields
 * (`image`, `portraitFlipX/Y`, `portraitCrop`, `expressions`, `avatarLook`) into a canonical `Avatar`.
 * Shared by the one-time vault conversion, `.sevenpack` import, and runtime fallback.
 */
export function sheetLegacyToAvatar(sheet: LegacyCharacterVisuals, rendererOverride?: string): Avatar | null {
  const hasImage = Boolean(sheet.image?.trim())
  const hasExpr = Boolean(sheet.expressions && Object.keys(sheet.expressions).length > 0)
  const hasLook = Boolean(
    sheet.avatarLook &&
      ((sheet.avatarLook.settings && Object.keys(sheet.avatarLook.settings).length > 0) ||
        (sheet.avatarLook.poses && Object.keys(sheet.avatarLook.poses).length > 0) ||
        (sheet.avatarLook.treatments && sheet.avatarLook.treatments.length > 0))
  )
  if (!hasImage && !hasExpr && !hasLook) return null

  const renderer = rendererOverride && avatarRendererInfo(rendererOverride) ? rendererOverride : PICTURE_RENDERER
  const look: CharacterAvatarLook = sheet.avatarLook ?? {}
  const baseCrop = sheet.portraitCrop

  const settings: SettingValues = {
    ...(look.settings ?? {}),
    picture: sheet.image ?? '',
    flipX: Boolean(sheet.portraitFlipX),
    flipY: Boolean(sheet.portraitFlipY),
    focusX: baseCrop?.focusX ?? DEFAULT_FRAMING.focusX,
    focusY: baseCrop?.focusY ?? DEFAULT_FRAMING.focusY,
    cropZoom: baseCrop?.zoom ?? DEFAULT_FRAMING.cropZoom
  }

  const poses: Record<string, SettingValues> = {}
  if (look.poses) {
    for (const [rawKey, v] of Object.entries(look.poses)) {
      const key = normalizeStateKey(rawKey)
      if (key) poses[key] = { ...v }
    }
  }
  if (sheet.expressions) {
    for (const [rawKey, expr] of Object.entries(sheet.expressions)) {
      const key = normalizeStateKey(rawKey)
      if (!key) continue
      const prev = poses[key] ?? {}
      const crop = expr.crop ?? baseCrop
      poses[key] = {
        ...prev,
        ...(expr.assetId ? { picture: expr.assetId } : {}),
        ...(expr.flipX !== undefined ? { flipX: expr.flipX } : {}),
        ...(expr.flipY !== undefined ? { flipY: expr.flipY } : {}),
        ...(crop
          ? { focusX: crop.focusX, focusY: crop.focusY, cropZoom: crop.zoom }
          : {})
      }
    }
  }

  const cleaned = cleanAvatar(
    {
      name: showName(sheet.title) || 'Character',
      description: '',
      renderer,
      settings,
      poses,
      treatments: look.treatments
    },
    null
  )
  const ts = sheet.updatedAt ?? Date.now()
  return {
    ...cleaned,
    id: `sheet:${sheet.id}`,
    createdAt: ts,
    updatedAt: ts
  }
}

/**
 * Returns the canonical `Avatar` for a character sheet (or `null` if none is configured).
 * Priority: linked library `avatarRef` (when resolved) -> embedded `sheet.avatar` -> legacy fields.
 */
export function characterAvatarOf(
  sheet: (LegacyCharacterVisuals & { avatar?: Avatar | null; avatarRef?: AvatarRef | null }) | null | undefined,
  libraryAvatars?: readonly Avatar[]
): Avatar | null {
  if (!sheet) return null
  const ref = sheet.avatarRef
  if (ref && ref.kind === 'avatar' && libraryAvatars?.length) {
    const linked = libraryAvatars.find((a) => a.id === ref.id)
    if (linked) return linked
  }
  if (sheet.avatar && avatarRendererInfo(sheet.avatar.renderer)) return sheet.avatar
  return sheetLegacyToAvatar(sheet)
}

/** Returns the base media asset ID of an Avatar (if any), for syncing lightweight thumbnail caches (`sheet.image`). */
export function avatarBaseMedia(avatar: Avatar | null | undefined): string | null {
  if (!avatar) return null
  const pic = avatar.settings?.picture
  if (typeof pic === 'string' && pic.trim()) return pic.trim()
  return null
}

/** Returns the best representative media asset ID for an Avatar (base picture first, else first configured pose picture). */
export function avatarPreviewMedia(avatar: Avatar | null | undefined): string | null {
  const base = avatarBaseMedia(avatar)
  if (base) return base
  if (!avatar) return null
  for (const pose of Object.values(avatar.poses ?? {})) {
    if (typeof pose.picture === 'string' && pose.picture.trim()) return pose.picture.trim()
  }
  return null
}

/** Returns true if the Avatar has any renderable visual (procedural renderer, base media/frames, or pose media/frames). */
export function avatarHasVisual(avatar: Avatar | null | undefined): boolean {
  if (!avatar) return false
  if (avatar.renderer !== PICTURE_RENDERER && avatar.renderer !== 'svg') return true
  if (typeof avatar.settings?.picture === 'string' && avatar.settings.picture.trim()) return true
  if (Array.isArray(avatar.settings?.frames) && avatar.settings.frames.length > 0) return true
  for (const pose of Object.values(avatar.poses ?? {})) {
    if (typeof pose.picture === 'string' && pose.picture.trim()) return true
    if (Array.isArray(pose.frames) && pose.frames.length > 0) return true
  }
  return false
}

/** Returns true if a sheet/NPC has any legacy character avatar fields that should be migrated into `avatar`. */
export function hasLegacySheetVisuals(sheet: Partial<CharacterSheet>): boolean {
  return Boolean(
    !sheet.avatar &&
      (sheet.image?.trim() ||
        sheet.portraitFlipX ||
        sheet.portraitFlipY ||
        sheet.portraitCrop ||
        (sheet.expressions && Object.keys(sheet.expressions).length > 0) ||
        sheet.avatarLook)
  )
}
