import type { Avatar } from '@shared/avatars'
import { NEUTRAL_MOOD, moodDef, nearestMood } from '@shared/moods'
import type { AvatarSignals } from './signals'

export function avatarPoseKey(avatar: Avatar, moodKeys: string[], s: AvatarSignals, reaction: string | null): string | null {
  if (s.state && s.state in avatar.poses) return s.state
  if (reaction && reaction in avatar.poses) return reaction
  if (s.reaction && s.reaction.kind in avatar.poses) return s.reaction.kind
  if (s.mood.strength > 0.5 && s.mood.name !== NEUTRAL_MOOD) {
    const def = moodDef(s.mood.name)
    const key = def ? nearestMood(def.energy, def.warmth, [NEUTRAL_MOOD, ...moodKeys]) : null
    if (key && key !== NEUTRAL_MOOD) return key
  }
  return s.activity in avatar.poses ? s.activity : null
}
