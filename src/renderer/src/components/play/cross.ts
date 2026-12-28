import type { Crossed, DestinationRecord, Held } from '@shared/game/crossing'
import { engine } from '../../lib/ipc'
import { playViewEvents } from './viewActs'

/** Sends people (left out: the party) somewhere in a world, and shows what anything that heard of it has to show. Rejects when they can't go. */
export async function cross(world: string, { who, to, by, seconds }: { who?: string[]; to: DestinationRecord; by: string; seconds?: number }): Promise<Crossed | Held> {
  const went = await engine('worlds.cross', { world, who, to, by, seconds })
  if (went.state === 'crossed') await playViewEvents(went.outcome.view, by, world)
  return went
}
