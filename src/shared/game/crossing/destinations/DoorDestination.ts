import type { PlacedRef } from '../../../effects'
import { entranceSpot, type WorldMapUse } from '../../../maps'
import type { Passage } from '../../interfaces/Passage'
import { CrossingError, Destination, nameOfPlace, registerDestination, type DestinationContext, type Landing } from '../Destination'
import { passageInto } from './PlaceDestination'

export class DoorDestination extends Destination {
  static readonly type: string = 'door'
  static readonly LABEL: string = 'Through a door'
  static readonly ICON: string = 'DoorOpen'
  static readonly DESCRIPTION: string = 'Inside a place, where one of its doors leads.'
  static readonly PARAMS = {
    place: { kind: 'worldPlace' as const, default: '', description: 'The place the door goes into.' },
    door: { kind: 'placeDoor' as const, host: 'place', default: '', description: 'Which of its doors. Empty takes its first.' }
  }

  private entrance(ctx: DestinationContext) {
    const place = this.text('place')
    const use = ctx.uses().find((u) => u.entrances?.[place])
    const entry = use?.entrances?.[place]
    const wanted = this.text('door')
    const door = wanted ? entry?.doors.find((d) => d.id === wanted) : entry?.doors[0]
    return use && entry && door ? { use, entry, door, place } : null
  }

  thing(ctx: DestinationContext): PlacedRef | null {
    const found = this.entrance(ctx)
    return found ? { map: found.use.map, id: found.entry.object } : null
  }

  passage(ctx: DestinationContext): Passage | null {
    return this.text('place') in ctx.places() ? passageInto(ctx, this.text('place')) : null
  }

  land(ctx: DestinationContext): Landing {
    const found = this.entrance(ctx)
    if (!found) throw new CrossingError('Select an available entrance for this Place.')
    const { use, entry, door, place } = found
    const target: WorldMapUse | null = ctx.use(door.destination)
    if (!target) throw new CrossingError('Missing destination for ' + door.label)
    const { layer, at } = entranceSpot(use.instance, entry)
    return {
      at: { map: target.map, layer: door.destinationLayer, at: door.arrival },
      where: place,
      inside: place,
      returnTo: { map: use.map, layer, at: { x: at.x + door.returnOffset.x, y: at.y + door.returnOffset.y } }
    }
  }

  words(ctx: DestinationContext): string {
    return nameOfPlace(ctx, this.text('place'))
  }
}

registerDestination(DoorDestination)
