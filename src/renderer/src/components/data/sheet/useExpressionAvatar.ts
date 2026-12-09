import { useMemo } from 'react'
import type { Avatar } from '@shared/avatars'
import { sheetToAvatar } from './sheetAvatar'
import { useSheetCharacter } from './useSheetVisuals'

/**
 * The character drawn as a live avatar in an expression, for standees: only when that expression carries a pose look
 * (motion, lean, tint, treatments from the Character Studio) that a flat picture cannot show. The picture and flips
 * already resolved for the line (`resolveExpressionVisual`) are kept, so explicit portraits still apply.
 */
export function useExpressionAvatar(
  sheetId: string | null | undefined,
  expression: string | null | undefined,
  resolved: { assetId?: string; flipX: boolean; flipY: boolean }
): Avatar | null {
  const sheet = useSheetCharacter(sheetId)
  const { assetId, flipX, flipY } = resolved
  return useMemo(() => {
    const want = expression?.trim().toLowerCase()
    const poses = sheet?.avatarLook?.poses
    if (!sheet || !want || !poses) return null
    const key = Object.keys(poses).find((k) => k.trim().toLowerCase() === want)
    if (!key) return null
    const avatar = sheetToAvatar(sheet, key)
    return { ...avatar, settings: { ...avatar.settings, ...(assetId ? { picture: assetId } : {}), flipX, flipY } }
  }, [sheet, expression, assetId, flipX, flipY])
}
