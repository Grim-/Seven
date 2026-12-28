import { cleanDestination, type Crossed, type Held } from '@shared/game/crossing'
import { partyMembers } from '@shared/game/save'
import { saveInPlay } from '../playLayer'
import { WorldError } from '../store'
import { crossTo, type CrossOptions } from './index'

export interface CrossRequest {
  world: string
  /** Who goes; left out, the party in play. */
  who?: string[]
  /** A destination: its `type` and that type's fields. */
  to: unknown
  by?: string
  seconds?: number
}

/** Moves people as Play, a board or an agent asked, checking what was asked first. */
export function crossAsAsked({ world, who, to, by, seconds }: CrossRequest, options: Pick<CrossOptions, 'show'> = {}): Crossed | Held {
  const destination = cleanDestination(to)
  if (!destination) throw new WorldError('That is not somewhere anyone can go.')
  const save = saveInPlay(world, true)
  if (!save) throw new WorldError('No active save in play.')
  const people = Array.isArray(who) && who.length ? who.filter((id): id is string => typeof id === 'string' && id.trim() !== '') : partyMembers(save)
  return crossTo(world, { who: people, to: destination, by: by?.trim() || 'Travel', ...(Number.isFinite(seconds) ? { seconds: Math.max(0, Number(seconds)) } : {}) }, options)
}
