import { requireId, requirePoint } from './geography'
import type { GameSave } from './save'
import type { Point } from '../shapes'
import { aboard } from './beings'

export interface PlaceReturn {
  map: string
  place: string | null
  object: string
  door: string
  at: Point
}

export interface PlaceVisit {
  map: string
  place: string
  returns: PlaceReturn[]
}

/** Keys live inside one GameSave. Copying a save preserves its internal references. */
export function placeStateKey(place: string, map: string): string {
  return 'place:' + JSON.stringify([place, map])
}

export function readPlaceVisit(raw: unknown): PlaceVisit | undefined {
  if (raw === undefined) return
  const visit = raw as PlaceVisit
  requireId(visit?.map, 'Active interior map')
  requireId(visit.place, 'Active Place')
  if (!Array.isArray(visit.returns) || !visit.returns.length) throw new Error('Missing Place return history.')
  const seen = new Set([visit.place])
  for (const [index, frame] of visit.returns.entries()) {
    requireId(frame?.map, 'Return map')
    requireId(frame.object, 'Return object')
    requireId(frame.door, 'Return entrance')
    requirePoint(frame.at, frame.object)
    if (!index && frame.place === null) continue
    requireId(frame.place, 'Parent Place')
    if (!index || seen.has(frame.place)) throw new Error('Invalid Place return chain at ' + frame.place)
    seen.add(frame.place)
  }
  return visit
}

export interface InteriorVisit {
  host: string
  map: string
  entrance: { map: string; at: Point }
  members: string[]
}

export function mapStateKey(save: GameSave | null | undefined, map: string): string {
  const visit = save?.interior
  if (visit?.map === map) return map + '@' + visit.host
  const location = save?.placeVisit
  return location?.map === map ? placeStateKey(location.place, map) : map
}

export function spawnGroup(save: GameSave, map: string): string {
  const instance = mapStateKey(save, map)
  return instance === map ? 'spawners' : 'spawners:' + instance
}

export function aboardPresence(save: GameSave, actor: string) {
  const visit = save.interior
  if (!visit?.members.includes(actor)) return null
  const standing = save.stand[visit.map]?.[actor]
  return standing ? aboard(visit.host, standing.at) : null
}

export function cleanInterior(raw: unknown): InteriorVisit | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  const v = raw as Partial<InteriorVisit>
  if (typeof v.host !== 'string' || !v.host || typeof v.map !== 'string' || !v.map || !Array.isArray(v.members)) return undefined
  const entry = v.entrance
  if (!entry || typeof entry.map !== 'string' || !Number.isFinite(entry.at?.x) || !Number.isFinite(entry.at?.y)) return undefined
  return { host: v.host, map: v.map, entrance: entry, members: v.members.filter(m => typeof m === 'string' && m) }
}
