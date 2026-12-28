import { entryLink, registerComponent, type Verb } from '../../core'
import type { DestinationRecord } from '../../crossing/Destination'
import type { ActionEvent } from '../Action'
import { WorldPiece } from './WorldPiece'

export class ChangeMap extends WorldPiece {
  static readonly type: string = 'world.changeMap'
  static readonly DESCRIPTION: string = 'Moves whoever it acts on to another map, now or when they choose to go.'
  static readonly PARAMS = {
    ...WorldPiece.PARAMS_BASE,
    map: { kind: 'entry' as const, entryKind: 'map', default: '', description: 'The map to go to.' },
    place: { kind: 'worldPlace' as const, default: '', description: 'The place on that map to arrive at. Empty arrives in the middle.' },
    button: { kind: 'flag' as const, default: false, description: 'Let them choose when to go instead of going straight away.' },
    seconds: { kind: 'duration' as const, default: 0, min: 0, description: 'How long the journey takes. 0 uses the clock\'s exit travel time.' }
  }
  static readonly SENTENCE: string = 'Send the {who} to {map}[ at {place}][, taking {seconds}]'
  static readonly ICON: string = 'DoorOpen'

  /** Whether they choose when to go. */
  get asks(): boolean {
    return this.params.button === true
  }

  get seconds(): number {
    return Math.max(0, Number(this.params.seconds) || 0)
  }

  /** Where it sends them: a place on its map, else wherever arrivals to it stand. Null until it has either. */
  destination(): DestinationRecord | null {
    const map = String(this.params.map ?? '').trim()
    const place = String(this.params.place ?? '').trim()
    if (place) return { type: 'place', place, map }
    return map ? { type: 'map', map } : null
  }

  affordances(): Verb[] {
    return String(this.params.map ?? '').trim()
      ? [{ id: 'world.travel', label: 'Travel via {name}', rank: 15 }]
      : []
  }

  handle(event: ActionEvent): void {
    const p = this.params
    this.send(event, 'change_map', { map: p.map, place: p.place, button: p.button, seconds: p.seconds })
    this.report(event, {}, `Goes to ${entryLink('map', String(p.map))}${p.place ? ` at ${String(p.place)}` : ''}.`)
    this.next(event)
  }
}

registerComponent(ChangeMap)
