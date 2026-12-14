import { useMemo } from 'react'
import { avatarHasVisual, avatarOfRef, characterAvatarOf, sheetIdOfRef, type Avatar } from '@shared/avatars'
import type { AgentProfile } from '@shared/types'
import { useAvatars } from '../../store/avatars'
import { useSheetCharacter } from '../data/sheet/useSheetVisuals'

export function useAgentAvatar(agent: AgentProfile | null | undefined): Avatar | null {
  const list = useAvatars((s) => s.list)
  const ref = agent?.look.avatar
  const linkedSheetId = sheetIdOfRef(ref) ?? (!ref ? (agent?.sheet ?? null) : null)
  const sheet = useSheetCharacter(linkedSheetId)

  return useMemo(() => {
    if (linkedSheetId && sheet) {
      const charAvatar = characterAvatarOf(sheet, list)
      if (charAvatar && avatarHasVisual(charAvatar)) return charAvatar
    }
    return avatarOfRef(ref, list)
  }, [ref, list, linkedSheetId, sheet])
}
