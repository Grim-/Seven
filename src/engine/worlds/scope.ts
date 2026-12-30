import { aboardPresence } from '@shared/game/interior'
import { createComponents, dayPartsOf, type ConditionScope, type ScopeLayer } from '@shared/game/core'
import { presenceOf } from '@shared/game/beings'
import type { GameSave } from '@shared/game/save'
import type { WorldSpot } from '@shared/maps'
import { zoneComponentsOf } from '@shared/game/zones'
import { findSheet, getSheet } from '../library/sheets'
import { findClock } from './time'
import { resolveActorZoneStack } from './zoneTick'

function layer(key: string | null, name: string | null, record: Record<string, unknown> | null): ScopeLayer | undefined {
  if (!key) return undefined
  return { key, name: name ?? key, comps: createComponents(zoneComponentsOf(record)) }
}

function standsOnMap(save: GameSave, actorId: string): string | undefined {
  return Object.keys(save.stand).find((map) => Boolean(save.stand[map]?.[actorId]))
}

/** What conditions about the World itself read. */
export function worldScope(save: GameSave, time = save.clock.time): ConditionScope {
  const clock = findClock(save)
  return { time, ...(clock ? { day: dayPartsOf(clock) } : {}), world: save.world }
}

/** What conditions about someone read; `spot` is where something that never moves by itself is (a placed object). */
export function actorScope(save: GameSave, actorId: string, time = save.clock.time, spot?: WorldSpot): ConditionScope {
  const stack = resolveActorZoneStack(save, actorId, spot)
  const being = save.beings?.[actorId]
  const map = spot?.map ?? presenceOf(being?.presence)?.spot?.()?.map ?? standsOnMap(save, actorId)
  return {
    ...worldScope(save, time),
    map,
    region: stack ? layer(stack.regionKey, stack.regionName, stack.region) : undefined,
    place: stack ? layer(stack.placeKey, stack.placeName, stack.place) : undefined,
    presence: presenceOf(being?.presence ?? aboardPresence(save, actorId))?.type ?? (map ? 'map' : undefined),
    knows: knownBy(save, actorId)
  }
}

function knownBy(save: GameSave, actorId: string): string[] | undefined {
  const ref = findSheet(actorId, save.world)
  return ref ? getSheet(ref).mind?.knowledge : undefined
}
