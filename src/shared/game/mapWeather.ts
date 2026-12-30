import { mapStateKey } from './interior'
import type { GameSave } from './save'
import type { SaveAtmosphereState } from './weather'
import { mergedEffects } from '../visualEffects/types'

/** A map, or with `layer` one map layer of it (a cellar inside a town). */
export interface WeatherSpot {
  map: string
  layer?: string | null
}

/** Where a map keeps the weather it has as a whole, beside that of its map layers. */
const WHOLE_MAP = ''

/** The weather a spot has: its map layer's own, else its map's, else the World's. Null when none was ever set. */
export function atmosphereAt(save: GameSave | null | undefined, spot: WeatherSpot | null | undefined): SaveAtmosphereState | null {
  if (!save) return null
  const own = spot?.map ? save.mapAtmospheres?.[mapStateKey(save, spot.map)] : undefined
  return (spot?.layer ? own?.[spot.layer] : undefined) ?? own?.[WHOLE_MAP] ?? save.atmosphere ?? null
}

/** The weather's id at a spot; clear skies when none was set. */
export const weatherAt = (save: GameSave | null | undefined, spot: WeatherSpot | null | undefined): string => atmosphereAt(save, spot)?.weather || 'clear'

export interface AtmosphereChange extends Omit<SaveAtmosphereState, 'updatedAt'> {
  /** What becomes of the effects already there; `merge` when left out. */
  effectsMode?: 'replace' | 'merge' | 'clear'
}

/** Sets the World's weather, or with a `spot` that map's own. Effects merge with those the same map (or the World) had. */
export function withAtmosphere(save: GameSave, { effectsMode = 'merge', effects = [], ...change }: AtmosphereChange, spot: WeatherSpot | null): GameSave {
  const key = spot ? mapStateKey(save, spot.map) : ''
  const own = save.mapAtmospheres?.[key]
  const layer = spot?.layer || WHOLE_MAP
  const had = effectsMode === 'merge' ? ((spot ? own?.[layer] : save.atmosphere)?.effects ?? []) : []
  const next = effectsMode === 'clear' ? [] : mergedEffects(had, effects)
  const atmosphere: SaveAtmosphereState = { ...change, ...(next.length ? { effects: next } : {}), updatedAt: save.clock.time }
  return spot ? { ...save, mapAtmospheres: { ...save.mapAtmospheres, [key]: { ...own, [layer]: atmosphere } } } : { ...save, atmosphere }
}

/** Takes a spot's own weather away, so it has its map's again, and a map the World's. */
export function withoutOwnAtmosphere(save: GameSave, spot: WeatherSpot): GameSave {
  const key = mapStateKey(save, spot.map)
  const { [spot.layer || WHOLE_MAP]: _gone, ...left } = save.mapAtmospheres?.[key] ?? {}
  const { [key]: _map, ...others } = save.mapAtmospheres ?? {}
  return { ...save, mapAtmospheres: Object.keys(left).length ? { ...others, [key]: left } : others }
}
