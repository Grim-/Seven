import { useMemo } from 'react'
import type { Avatar } from '@shared/avatars'
import { ACTIVITIES, NEUTRAL_MOOD, moodDef, poseOf, type Activity, type AvatarPose } from '@shared/moods'
import type { CharacterPortraitCrop } from '@shared/types'
import { sheetToAvatar } from './sheetAvatar'
import { useSheetCharacter } from './useSheetVisuals'


/**
 * The live signals a character shows for an expression: a mood key (happy, angry…) drives the avatar's mood energy,
 * warmth, colour and motion exactly as an agent's mood does; activity and reaction keys play those poses; a speaking
 * character talks.
 */
export function expressionPose(expression: string | null | undefined, speaking: boolean): AvatarPose {
  const p = poseOf(expression?.trim().toLowerCase())
  const def = moodDef(p?.mood)
  const activity: Activity = p?.activity ?? (speaking ? 'talking' : 'idle')
  return {
    ...(def && def.name !== NEUTRAL_MOOD ? { mood: p?.mood, energy: def.energy, warmth: def.warmth } : {}),
    activity,
    rate: ACTIVITIES.find((a) => a.name === activity)?.previewRate ?? 0,
    reaction: p?.reaction ?? null
  }
}

/**
 * A sheet character as a live avatar for a stage standee: the sheet's own renderer, poses, motion, mood colour and
 * treatments (the same projection the chat avatar uses), showing `expression`. Custom expression keys (not a mood,
 * activity or reaction) are projected onto the avatar since signals cannot select them. The picture, flips and crop
 * already resolved for the line (`resolveExpressionVisual`) are kept, so explicit portraits still apply.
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
  const { assetId, flipX, flipY } = resolved
  const key = expression?.trim().toLowerCase() || ''
  return useMemo(() => {
    if (!sheet || !(sheet.image || assetId || Object.keys(sheet.expressions ?? {}).length)) return null
    const custom = key && !poseOf(key) ? key : null
    const base = sheetToAvatar(sheet, custom)
    const poses: Avatar['poses'] = {}
    const story: Avatar['settings'] = { flipX, flipY, ...(motion !== undefined ? { motion } : {}) }
    for (const [k, v] of Object.entries(base.poses)) poses[k] = { ...v, ...story }
    const avatar: Avatar = {
      ...base,
      poses,
      settings: {
        ...base.settings,
        ...(assetId ? { picture: assetId } : {}),
        ...story
      }
    }
    return { avatar, pose: expressionPose(key, speaking) }
  }, [sheet, key, assetId, flipX, flipY, speaking, motion])
}
