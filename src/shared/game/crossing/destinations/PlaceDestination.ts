import { mapThingKey, layerOn, PLACE_THING, placeSpot, type WorldMapUse } from '../../../maps'
import { mapSpaces } from '../../../mapLayers/completeMap'
import { parentOf } from '../../geography'
import type { Passage } from '../../interfaces/Passage'
import { resolvePlaceNav } from '../../zones'
import { CrossingError, Destination, destinationOf, nameOfPlace, registerDestination, type DestinationContext, type Landing } from '../Destination'

/** What the way into a Place asks: its Map Portal's rules, else its scene's. */
export function passageInto(ctx: DestinationContext, place: string): Passage | null {
  const nav = resolvePlaceNav(place, ctx.places(), ctx.save.flags)
  return nav.portal ?? nav.scene
}

export class PlaceDestination extends Destination {
  static readonly type: string = 'place'
  static readonly LABEL: string = 'A place'
  static readonly ICON: string = 'Landmark'
  static readonly DESCRIPTION: string = 'At one of the world\'s places: outside its door, where its Map Portal leads, at its spawn point, or in its scene.'
  static readonly PARAMS = {
    place: { kind: 'worldPlace' as const, default: '', description: 'The place to go to.' },
    map: { kind: 'entry' as const, entryKind: 'map', default: '', description: 'Which map it is on, when it is on several. Empty finds it.' }
  }

  land(ctx: DestinationContext, who: string, group: readonly string[]): Landing {
    const place = this.text('place')
    const places = ctx.places()
    if (!place || !(place in places)) throw new CrossingError(place ? `There is no place "${place}" in this world.` : 'No place has been picked to go to.')
    const named = this.text('map')
    const only = named ? ctx.use(named) : null
    if (named && !only) throw new CrossingError(`${named} is not one of this world's maps.`)
    const uses = only ? [only] : ctx.uses()
    const door = this.outsideDoor(ctx, uses, place)
    if (door) return { ...door, where: place, inside: parentOf(places, place) }
    const portal = only ? null : resolvePlaceNav(place, places, ctx.save.flags).portal
    const beyond = destinationOf(portal?.destination(ctx))
    if (beyond) {
      const led = beyond.land(ctx, who, group)
      return { ...led, where: led.where ?? place }
    }
    for (const use of uses) {
      for (const layer of mapSpaces(use.instance)) {
        const spawn = layer.spawnPoints?.find((point) => point.id === place)
        if (spawn) return { at: { map: use.map, layer: layer.id, at: spawn.at }, where: place, inside: null }
      }
    }
    return { at: only ? { map: only.map, ...ctx.arrival(only.map) } : null, where: place, inside: null }
  }

  private outsideDoor(ctx: DestinationContext, uses: readonly WorldMapUse[], place: string): Pick<Landing, 'at'> | null {
    for (const use of uses) {
      if (!layerOn(use, mapThingKey(PLACE_THING, place), ctx.save.flags)) throw new CrossingError(`${nameOfPlace(ctx, place)} is closed right now.`)
      const spot = placeSpot(use, place)
      if (spot) return { at: { map: use.map, ...spot } }
    }
    return null
  }

  /** Standing outside its door, or on a map named for it, isn't going in: only going in can be sealed. */
  passage(ctx: DestinationContext): Passage | null {
    const place = this.text('place')
    if (this.text('map') || !(place in ctx.places()) || ctx.uses().some((use) => placeSpot(use, place))) return null
    return passageInto(ctx, place)
  }

  words(ctx: DestinationContext): string {
    return nameOfPlace(ctx, this.text('place'))
  }
}

registerDestination(PlaceDestination)
