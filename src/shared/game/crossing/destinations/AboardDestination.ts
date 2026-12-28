import { beingOf } from '../../beings'
import { CrossingError, Destination, registerDestination, type DestinationContext, type Landing } from '../Destination'

export class AboardDestination extends Destination {
  static readonly type: string = 'aboard'
  static readonly LABEL: string = 'Inside a vessel'
  static readonly ICON: string = 'Ship'
  static readonly DESCRIPTION: string = 'On board a vessel, or inside a creature or thing with a space of its own.'
  static readonly PARAMS = {
    host: { kind: 'boardable' as const, default: '', description: 'The vessel or container to go into.' }
  }

  land(ctx: DestinationContext): Landing {
    const host = this.text('host')
    if (!host) throw new CrossingError('No vessel has been picked to go into.')
    const at = ctx.inside(host)
    if (!at) throw new CrossingError('There is no entrance here.')
    if (!ctx.use(at.map)) throw new CrossingError('This interior is not a map in this world.')
    const entrance = ctx.outside(host)
    if (!entrance) throw new CrossingError('It is not on a map.')
    return { at, inside: null, host, returnTo: entrance, spread: true }
  }

  words(ctx: DestinationContext): string {
    return beingOf(ctx.save, this.text('host'))?.entity.name ?? this.text('host')
  }
}

registerDestination(AboardDestination)
