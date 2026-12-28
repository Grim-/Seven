import { isBoardable } from '@shared/game/interfaces'
import { GameEntity } from '@shared/game/core'
import type { DestinationContext } from '@shared/game/crossing'
import type { GameSave } from '@shared/game/save'
import { mapUseInPlay, placeSpot, type WorldMapUse, type WorldSpot } from '@shared/maps'
import { PLACE_TYPE_KEY } from '@shared/world'
import { gameCatalog } from '../../../modules/game/characters'
import { arrivalSpot } from '../arrivals'
import { locateBody } from '../forms/body'
import { worlds } from '../store'

/** What destinations ask of a world in play; each part is read once, when first asked for. */
export function destinationContext(world: string, save: GameSave): DestinationContext {
  let uses: WorldMapUse[] | null = null
  let places: Record<string, Record<string, unknown>> | null = null
  const allUses = () => (uses ??= worlds.outlineUses(world))
  const use = (map: string) => allUses().find((u) => u.map === map) ?? allUses().find((u) => u.template === map) ?? null
  const body = (host: string) => locateBody(save, host, gameCatalog())
  return {
    save,
    use,
    uses: allUses,
    places: () => (places ??= worlds.entities(world, PLACE_TYPE_KEY, false)),
    arrival: (map) => arrivalSpot(world, map, save),
    inside: (host): WorldSpot | null => {
      const found = body(host)?.body
      const space = found instanceof GameEntity ? found.comps.find((c) => isBoardable(c)) : found
      const into = isBoardable(space) ? space.spaceInside() : null
      const on = into ? use(into.map) : null
      if (!into || !on) return null
      return { map: on.map, ...(into.spot ?? placeSpot(mapUseInPlay(on, save.flags), into.place) ?? arrivalSpot(world, on.map, save)) }
    },
    outside: (host) => body(host)?.standing() ?? null
  }
}
