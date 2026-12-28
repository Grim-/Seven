import type { WorldSpot } from '../../maps'
import { beingOf, presenceOf } from '../beings'
import { requireId, requirePoint } from '../geography'
import { partyMembers, type GameSave } from '../save'

/** One step of someone's way back: the spot they left, and what leaving it led to. */
export interface CameFrom extends WorldSpot {
  /** The Place they were in there; null when they were in none. */
  place: string | null
  to: { map: string; place: string | null }
}

/** The spot someone is on in a save, whichever map has them; null when they stand on none. */
export function whereIs(save: GameSave, who: string): WorldSpot | null {
  for (const [map, list] of Object.entries(save.stand)) if (list[who]) return { map, ...list[who] }
  return presenceOf(beingOf(save, who)?.presence)?.spot?.() ?? null
}

/** Someone's way back, the latest step last. Empty once they were stood on another map by hand: it no longer leads from where they are. */
export function wayBack(save: GameSave, who: string): CameFrom[] {
  const way = save.cameFrom?.[who] ?? []
  const last = way.at(-1)
  return last && whereIs(save, who)?.map === last.to.map ? way : []
}

/** The Place someone went into and is still in, and its map; null when they are in none. */
export function visitOf(save: GameSave | null | undefined, who: string | null | undefined): { map: string; place: string } | null {
  const to = save && who ? wayBack(save, who).at(-1)?.to : undefined
  return to?.place ? { map: to.map, place: to.place } : null
}

/** The Place a map is being played as: the one its party (else anyone who came in) entered it by. A map two places share is kept apart by it. */
export function placeInPlay(save: GameSave, map: string): string | null {
  const on = (who: string) => whereIs(save, who)?.map === map
  const who = partyMembers(save).find(on) ?? Object.keys(save.cameFrom ?? {}).find(on)
  return visitOf(save, who)?.place ?? null
}

/** Someone's way back after going from one spot to another. Arriving where an earlier step began is having gone back there. */
export function wayAfter(way: CameFrom[], from: (WorldSpot & { place: string | null }) | null, to: { map: string; place: string | null }): CameFrom[] {
  if (!from) return []
  if (from.map === to.map && from.place === to.place) return way
  const been = way.findIndex((step) => step.map === to.map && step.place === to.place)
  return been >= 0 ? way.slice(0, been) : [...way, { ...from, to }]
}

const placeOr = (raw: unknown): string | null => (typeof raw === 'string' && raw ? raw : null)

function cleanStep(raw: unknown): CameFrom {
  const step = raw as CameFrom
  requireId(step?.map, 'Return map')
  requireId(step.layer, 'Return map layer')
  requirePoint(step.at, 'Return point')
  requireId(step.to?.map, 'Map it led to')
  return { map: step.map, layer: step.layer, at: { x: step.at.x, y: step.at.y }, place: placeOr(step.place), to: { map: step.to.map, place: placeOr(step.to.place) } }
}

export function cleanCameFrom(raw: unknown): Record<string, CameFrom[]> | undefined {
  if (raw === undefined) return undefined
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('Ways back must be kept by person.')
  const kept = Object.entries(raw).filter((entry): entry is [string, unknown[]] => Array.isArray(entry[1]) && entry[1].length > 0)
  return kept.length ? Object.fromEntries(kept.map(([who, way]) => [who, way.map(cleanStep)])) : undefined
}
