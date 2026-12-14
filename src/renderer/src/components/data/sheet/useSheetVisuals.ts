import { useEffect, useState } from 'react'
import { avatarBaseMedia, characterAvatarOf, hasNonDefaultCrop, readAvatarFraming } from '@shared/avatars'
import type { CharacterExpressionMedia, CharacterPortraitCrop, CharacterSheet } from '@shared/types'
import { splitNpcRef } from '@shared/worldNpcs'
import { engine, on } from '../../../lib/ipc'

export interface SheetVisuals {
  image: string | null
  portraitFlipX?: boolean
  portraitFlipY?: boolean
  portraitCrop?: CharacterPortraitCrop
  expressions?: Record<string, CharacterExpressionMedia>
}

const cache = new Map<string, SheetVisuals | null>()
const sheetCache = new Map<string, CharacterSheet | null>()
const sheetWatchers = new Map<string, Set<(sheet: CharacterSheet | null) => void>>()

function toVisuals(s: CharacterSheet | null): SheetVisuals | null {
  if (!s) return null
  const av = characterAvatarOf(s)
  if (av) {
    const base = readAvatarFraming(av.settings)
    const expressions: Record<string, CharacterExpressionMedia> = {}
    for (const [k, pose] of Object.entries(av.poses ?? {})) {
      const pic = typeof pose.picture === 'string' ? pose.picture.trim() : ''
      const f = readAvatarFraming(pose, base)
      const hasPoseCrop = (pose.cropZoom !== undefined || pose.focusX !== undefined || pose.focusY !== undefined) && hasNonDefaultCrop(f)
      if (pic || hasPoseCrop || pose.flipX !== undefined || pose.flipY !== undefined) {
        expressions[k] = {
          assetId: pic,
          ...(pose.flipX !== undefined ? { flipX: Boolean(pose.flipX) } : {}),
          ...(pose.flipY !== undefined ? { flipY: Boolean(pose.flipY) } : {}),
          ...(hasPoseCrop ? { crop: { focusX: f.focusX, focusY: f.focusY, zoom: f.cropZoom } } : {})
        }
      }
    }
    return {
      image: avatarBaseMedia(av) ?? s.image ?? null,
      ...(base.flipX ? { portraitFlipX: true } : {}),
      ...(base.flipY ? { portraitFlipY: true } : {}),
      ...(hasNonDefaultCrop(base) ? { portraitCrop: { focusX: base.focusX, focusY: base.focusY, zoom: base.cropZoom } } : {}),
      ...(Object.keys(expressions).length ? { expressions } : {})
    }
  }
  return {
    image: s.image ?? null,
    ...(s.portraitFlipX ? { portraitFlipX: true } : {}),
    ...(s.portraitFlipY ? { portraitFlipY: true } : {}),
    ...(s.portraitCrop ? { portraitCrop: s.portraitCrop } : {}),
    ...(s.expressions && Object.keys(s.expressions).length ? { expressions: s.expressions } : {})
  }
}

/**
 * The whole character behind an avatar, so a sheet's portrait can be drawn with the same motion,
 * poses and treatments a coded avatar gets. Shares one fetch and one cache per sheet.
 */
export function useSheetCharacter(sheetId: string | null | undefined): CharacterSheet | null {
  const cleanId = sheetId?.trim() || ''
  const [sheet, setSheet] = useState<CharacterSheet | null>(() => (cleanId ? (sheetCache.get(cleanId) ?? null) : null))

  useEffect(() => {
    if (!cleanId) {
      setSheet(null)
      return
    }
    const watchers = sheetWatchers.get(cleanId) ?? new Set()
    watchers.add(setSheet)
    sheetWatchers.set(cleanId, watchers)
    const load = () => {
      void engine('sheets.get', { id: cleanId })
        .then((next) => {
          sheetCache.set(cleanId, next ?? null)
          for (const tell of sheetWatchers.get(cleanId) ?? []) tell(next ?? null)
        })
        .catch(() => undefined)
    }
    if (sheetCache.has(cleanId)) setSheet(sheetCache.get(cleanId) ?? null)
    else load()
    const npcRef = splitNpcRef(cleanId)
    const offs = npcRef
      ? [
          on('npcs.changed', ({ world }) => {
            if (!world || world === npcRef.world) load()
          }),
          on('saves.changed', ({ world }) => {
            if (!world || world === npcRef.world) load()
          })
        ]
      : [
          on('page.changed', ({ id }) => {
            if (id === cleanId || id.endsWith(`/${cleanId}`)) load()
          })
        ]
    return () => {
      watchers.delete(setSheet)
      if (!watchers.size) sheetWatchers.delete(cleanId)
      offs.forEach((off) => off())
    }
  }, [cleanId])

  return sheet
}

/**
 * Loads portrait, default flip flags, and mood/expression media overrides for any Character Sheet or World NPC.
 * Automatically stays in sync with sheet/NPC saves.
 */
export function useSheetVisuals(sheetId: string | null | undefined): SheetVisuals | null {
  const cleanId = sheetId?.trim() || ''
  const [visuals, setVisuals] = useState<SheetVisuals | null>(() =>
    cleanId ? (cache.get(cleanId) ?? null) : null
  )

  useEffect(() => {
    if (!cleanId) {
      setVisuals(null)
      return
    }
    let alive = true
    const load = () => {
      void engine('sheets.get', { id: cleanId })
        .then((sheet) => {
          const next = toVisuals(sheet)
          cache.set(cleanId, next)
          if (alive) setVisuals(next)
        })
        .catch(() => {
          if (alive && !cache.has(cleanId)) setVisuals(null)
        })
    }
    load()
    const npcRef = splitNpcRef(cleanId)
    const offs = npcRef
      ? [
          on('npcs.changed', ({ world }) => {
            if (!world || world === npcRef.world) load()
          }),
          on('saves.changed', ({ world }) => {
            if (!world || world === npcRef.world) load()
          })
        ]
      : [
          on('page.changed', ({ id }) => {
            if (id === cleanId || id.endsWith(`/${cleanId}`)) load()
          })
        ]
    return () => {
      alive = false
      offs.forEach((off) => off())
    }
  }, [cleanId])

  return visuals
}

/** A sheet's expression entry by key, matched without regard to case or surrounding spaces. */
function findExpression(
  expressions: Record<string, CharacterExpressionMedia> | undefined,
  key: string | undefined
): CharacterExpressionMedia | undefined {
  const want = key?.trim().toLowerCase()
  if (!want || !expressions) return undefined
  if (expressions[want]) return expressions[want]
  const match = Object.keys(expressions).find((k) => k.trim().toLowerCase() === want)
  return match ? expressions[match] : undefined
}

/**
 * The picture, flips and crop to draw a character with. A matched expression's own picture wins over a fixed
 * portrait (a cast member's or a line's), so setting a mood on a line always changes the face; a fixed portrait
 * is used when the expression has no picture of its own.
 */
export function resolveExpressionVisual(
  visuals: SheetVisuals | null | undefined,
  opts: {
    explicitImage?: string
    expression?: string
    flipX?: boolean
    flipY?: boolean
    fallbackImage?: string
  }
): {
  assetId?: string
  flipX: boolean
  flipY: boolean
  crop?: CharacterPortraitCrop
  matchedExpression: boolean
} {
  const expr = findExpression(visuals?.expressions, opts.expression)
  if (opts.explicitImage && !expr?.assetId) {
    return {
      assetId: opts.explicitImage,
      flipX: opts.flipX ?? visuals?.portraitFlipX ?? false,
      flipY: opts.flipY ?? visuals?.portraitFlipY ?? false,
      crop: expr?.crop ?? visuals?.portraitCrop,
      matchedExpression: false
    }
  }
  if (expr) {
    return {
      assetId: expr.assetId || visuals?.image || opts.fallbackImage || undefined,
      flipX: opts.flipX ?? expr.flipX ?? visuals?.portraitFlipX ?? false,
      flipY: opts.flipY ?? expr.flipY ?? visuals?.portraitFlipY ?? false,
      crop: expr.crop ?? visuals?.portraitCrop,
      matchedExpression: true
    }
  }
  return {
    assetId: visuals?.image || opts.fallbackImage || undefined,
    flipX: opts.flipX ?? visuals?.portraitFlipX ?? false,
    flipY: opts.flipY ?? visuals?.portraitFlipY ?? false,
    crop: visuals?.portraitCrop,
    matchedExpression: false
  }
}
