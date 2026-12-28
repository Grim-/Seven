import { mapSpaces } from '../../../mapLayers/completeMap'
import { mapPoint } from '../../core/params'
import { CrossingError, Destination, registerDestination, type DestinationContext, type Landing } from '../Destination'

export class SpotDestination extends Destination {
  static readonly type: string = 'spot'
  static readonly LABEL: string = 'A spot on a map'
  static readonly ICON: string = 'MapPin'
  static readonly DESCRIPTION: string = 'One exact spot on one of the world\'s maps.'
  static readonly PARAMS = {
    point: { kind: 'mapPoint' as const, default: null, description: 'The map, its map layer and the spot in it.' }
  }

  land(ctx: DestinationContext): Landing {
    const point = mapPoint(this.params.point)
    if (!point) throw new CrossingError('No spot has been picked to go to.')
    const use = ctx.use(point.map)
    if (!use) throw new CrossingError(`${point.map} is not one of this world's maps.`)
    if (!mapSpaces(use.instance).some((l) => l.id === point.layer)) throw new CrossingError(`${use.instance.name} has no map layer "${point.layer}".`)
    return { at: { map: use.map, layer: point.layer, at: point.at }, where: point.place ?? null, inside: null }
  }

  words(ctx: DestinationContext): string {
    const point = mapPoint(this.params.point)
    return point ? ctx.use(point.map)?.instance.name ?? point.map : 'nowhere'
  }
}

registerDestination(SpotDestination)
