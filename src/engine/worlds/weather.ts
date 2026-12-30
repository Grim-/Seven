import { whereIs } from '@shared/game/crossing/cameFrom'
import { weatherAt } from '@shared/game/mapWeather'
import { standingIn, type GameSave } from '@shared/game/save'
import { findSheet } from '../library/sheets'
import { worlds } from './store'

/** The weather where someone stands; the World's when they stand on no map. */
export function weatherAround(world: string, save: GameSave | null, who: string | null): string {
  if (!save || !who) return weatherAt(save, null)
  const sheet = findSheet(who, world) ?? who
  return weatherAt(save, whereIs(save, sheet) ?? standingIn(save, worlds.outlineUses(world), sheet))
}
