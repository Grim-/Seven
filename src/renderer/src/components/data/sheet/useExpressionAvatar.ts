import { useMemo } from 'react'
import { avatarHasVisual, characterAvatarOf, normalizeStateKey, type Avatar } from '@shared/avatars'
import { ACTIVITIES, NEUTRAL_MOOD, moodDef, poseOf, type Activity, type AvatarPose } from '@shared/moods'
import type { CharacterPortraitCrop } from '@shared/types'
import { useAvatars } from '../../../store/avatars'
import { useSheetCharacter } from './useSheetVisuals'

/**
 * The live signals a character shows for an expression: a mood key (happy, angry…) drives the avatar's mood energy,
 * warmth, colour and motion; activity and reaction keys play those poses; custom state keys (smirk, hooded…) select
 * that pose natively via `AvatarPose.state`; a speaking character talks.
 */
export function expressionPose(expression: string | null | undefined, speaking: boolean): AvatarPose {
  const clean = normalizeStateKey(expression)
  const p = poseOf(clean)
  const def = moodDef(p?.mood)
  const activity: Activity = p?.activity ?? (speaking ? 'talking' : 'idle')
  return {
    ...(def && def.name !== NEUTRAL_MOOD ? { mood: p?.mood, energy: def.energy, warmth: def.warmth } : {}),
    activity,
    rate: ACTIVITIES.find((a) => a.name === activity)?.previewRate ?? 0,
    reaction: p?.reaction ?? null,
    state: clean && !p ? clean : null
  }
}

/**
 * Resolves a character sheet's canonical `Avatar` for a stage standee (Storyboards, VN Director, Play View),
 * preserving all renderers (Picture, SVG, Glyph, Lattice), custom states, framing, motion, mood colour,
 * and treatments while applying per-line storyboard overrides (`assetId`, `flipX`, `flipY`, `motion`).
 */
export function useStageCharacterAvatar(
  sheetId: string | null | undefined,
  expression: string | null | undefined,
  resolved: { assetId?: string; flipX: boolean; flipY: boolean; crop?: CharacterPortraitCrop },
  speaking: boolean,
  /** Motion the story sets for this character; unset keeps the sheet's own (including per-pose Motion). */
  motion?: number
): { avatar: Avatar; pose: AvatarPose } | null {
  const sheet = useSheetCharacter(sheetId)
  const libraryAvatars = useAvatars((s) => s.list)
  const { assetId, flipX, flipY } = resolved
  const key = normalizeStateKey(expression)
  return useMemo(() => {
    const base = characterAvatarOf(sheet, libraryAvatars)
    if (!base || (!avatarHasVisual(base) && !assetId)) return null
    const poses: Avatar['poses'] = {}
    const story: Avatar['settings'] = { flipX, flipY, ...(motion !== undefined ? { motion } : {}) }
    for (const [k, v] of Object.entries(base.poses)) poses[k] = { ...v, ...story }
    const avatar: Avatar = {
      ...base,
      poses,
      settings: {
        ...base.settings,
        ...(assetId && !base.settings.picture ? { picture: assetId } : {}),
        ...story
      }
    }
    return { avatar, pose: expressionPose(key, speaking) }
  }, [sheet, libraryAvatars, key, assetId, flipX, flipY, speaking, motion])
}
