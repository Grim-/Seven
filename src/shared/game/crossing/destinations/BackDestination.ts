import { wayBack, whereIs } from '../cameFrom'
import { CrossingError, Destination, nameOfPlace, registerDestination, type DestinationContext, type Landing } from '../Destination'

export class BackDestination extends Destination {
  static readonly type: string = 'back'
  static readonly LABEL: string = 'The way back'
  static readonly ICON: string = 'Undo2'
  static readonly DESCRIPTION: string = 'Where each person came in from.'

  land(ctx: DestinationContext, who: string, group: readonly string[]): Landing {
    const { save } = ctx
    const aboard = save.interior
    if (aboard?.members.includes(who)) {
      // A vessel lets them off where it is now; one carried inside itself, where they went in.
      const now = ctx.outside(aboard.host)
      const at = now && now.map !== aboard.map ? now : aboard.entrance
      const step = wayBack(save, who).at(-1)
      return { at, inside: step?.map === at.map ? step.place : null, back: true, spread: true }
    }
    // Someone who joined the others inside goes out the way they came in.
    const here = whereIs(save, who)?.map
    const step = [who, ...group].map((id) => wayBack(save, id).at(-1)).find((s) => s?.to.map === here)
    if (!step) throw new CrossingError('There is no way back from here.')
    if (!ctx.use(step.map)) throw new CrossingError(`The way back led to ${step.map}, which is no longer in this world.`)
    return { at: { map: step.map, layer: step.layer, at: step.at }, where: step.place, inside: step.place, back: true }
  }

  words(ctx: DestinationContext): string {
    const { save } = ctx
    const step = Object.keys(save.cameFrom ?? {}).map((who) => wayBack(save, who).at(-1)).find(Boolean)
    const map = save.interior?.entrance.map ?? step?.map
    if (step?.place && !save.interior) return nameOfPlace(ctx, step.place)
    return (map && ctx.use(map)?.instance.name) || 'where they came from'
  }
}

registerDestination(BackDestination)
