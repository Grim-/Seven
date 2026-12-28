import { placedKey } from '@shared/effects'
import { placeInPlay } from '@shared/game/crossing/cameFrom'
import { mapStateKey } from '@shared/game/interior'
import type { GameSave } from '@shared/game/save'
import type { WorldMapOutline } from '@shared/mapLayers'
import { mapInPlay, mapUseInPlay, placeContext } from '@shared/maps'
import { EngineHeldMap } from './heldMaps'

/** A map as it stands in play for this save, held a chunk at a time. */
export function activeMap(world: string, save: GameSave, outline: WorldMapOutline, places: Record<string, Record<string, unknown>>): EngineHeldMap {
  const use = outline.use
  const map = placeContext(use, places, placeInPlay(save, use.map), save.flags)
  const instance = mapStateKey(save, map.id)
  return new EngineHeldMap(world, outline, mapInPlay(map, mapUseInPlay(use, save.flags), save.flags,
    id => save.thingFlags[placedKey({ map: instance, id })] ?? {}, save.mapLayers?.[instance]))
}
