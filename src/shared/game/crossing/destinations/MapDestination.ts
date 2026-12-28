import { CrossingError, Destination, registerDestination, type DestinationContext, type Landing } from '../Destination'

export class MapDestination extends Destination {
  static readonly type: string = 'map'
  static readonly LABEL: string = 'A map'
  static readonly ICON: string = 'Map'
  static readonly DESCRIPTION: string = 'Where arrivals to one of the world\'s maps stand: its spawn point, else open ground near its middle.'
  static readonly PARAMS = {
    map: { kind: 'entry' as const, entryKind: 'map', default: '', description: 'The map to arrive on.' }
  }

  land(ctx: DestinationContext): Landing {
    const map = this.text('map')
    if (!map) throw new CrossingError('No map has been picked to go to.')
    const use = ctx.use(map)
    if (!use) throw new CrossingError(`${map} is not one of this world's maps.`)
    return { at: { map: use.map, ...ctx.arrival(use.map) }, where: null, inside: null }
  }

  words(ctx: DestinationContext): string {
    return ctx.use(this.text('map'))?.instance.name ?? this.text('map')
  }
}

registerDestination(MapDestination)
