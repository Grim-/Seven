import type { GameSave } from './save'
import type { WorldSpot } from '../maps'
import { aboard } from './beings'
import { placeInPlay } from './crossing/cameFrom'

/** Keys live inside one GameSave. Copying a save preserves its internal references. */
export function placeStateKey(place: string, map: string): string {
  return 'place:' + JSON.stringify([place, map])
}

export interface InteriorVisit {
  host: string
  map: string
  entrance: WorldSpot
  members: string[]
}

export function mapStateKey(save: GameSave | null | undefined, map: string): string {
  const visit = save?.interior
  if (visit?.map === map) return map + '@' + visit.host
  const place = save ? placeInPlay(save, map) : null
  return place ? placeStateKey(place, map) : map
}

export function spawnGroup(save: GameSave, map: string): string {
  const instance = mapStateKey(save, map)
  return instance === map ? 'spawners' : 'spawners:' + instance
}

export function aboardPresence(save: GameSave, actor: string) {
  const visit = save.interior
  if (!visit?.members.includes(actor)) return null
  const standing = save.stand[visit.map]?.[actor]
  return standing ? aboard(visit.host, standing) : null
}

export function cleanInterior(raw: unknown): InteriorVisit | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  const v = raw as Partial<InteriorVisit>
  if (typeof v.host !== 'string' || !v.host || typeof v.map !== 'string' || !v.map || !Array.isArray(v.members)) return undefined
  const entry = v.entrance
  if (!entry || typeof entry.map !== 'string' || !Number.isFinite(entry.at?.x) || !Number.isFinite(entry.at?.y)) return undefined
  return { host: v.host, map: v.map, entrance: entry, members: v.members.filter(m => typeof m === 'string' && m) }
}
