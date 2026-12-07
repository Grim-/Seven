import { useEffect, useState } from 'react'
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

function toVisuals(s: CharacterSheet | null): SheetVisuals | null {
  if (!s) return null
  return {
    image: s.image ?? null,
    ...(s.portraitFlipX ? { portraitFlipX: true } : {}),
    ...(s.portraitFlipY ? { portraitFlipY: true } : {}),
    ...(s.portraitCrop ? { portraitCrop: s.portraitCrop } : {}),
    ...(s.expressions && Object.keys(s.expressions).length ? { expressions: s.expressions } : {})
  }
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
  const exprKey = opts.expression?.trim().toLowerCase()
  const expr = exprKey && visuals?.expressions ? visuals.expressions[exprKey] : undefined
  if (opts.explicitImage) {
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
