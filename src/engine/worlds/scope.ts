import { aboardPresence } from '@shared/game/interior'
import { createComponents, dayPartsOf, type ConditionScope, type ScopeLayer } from '@shared/game/core'
import { presenceOf } from '@shared/game/beings'
import type { GameSave } from '@shared/game/save'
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

export function actorScope(save: GameSave, actorId: string, time = save.clock.time): ConditionScope {
  const stack = resolveActorZoneStack(save, actorId)
  const being = save.beings?.[actorId]
  const map = presenceOf(being?.presence)?.spot?.()?.map ?? standsOnMap(save, actorId)
  const clock = findClock(save)
  return {
    time,
    ...(clock ? { day: dayPartsOf(clock) } : {}),
    world: save.world,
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
