import type { MapSpot } from '../../../maps'
import { registerPresence, type Presence, type PresenceRecord } from '../presence'

const TYPE = 'aboard'

/** Aboard a vessel Being, at a spot (map layer and point) of the vessel's interior. */
class Aboard implements Presence {
  readonly type = TYPE

  constructor(
    readonly vessel: string,
    readonly deck: MapSpot
  ) {}

  deckSpot(): MapSpot { return this.deck }

  container(): string | null {
    return this.vessel
  }

  at(): string {
    return `aboard ${this.vessel}`
  }

  toRecord(): PresenceRecord {
    return { type: TYPE, vessel: this.vessel, layer: this.deck.layer, at: { x: this.deck.at.x, y: this.deck.at.y } }
  }
}

export function aboard(vessel: string, spot: MapSpot): PresenceRecord {
  return new Aboard(vessel, spot).toRecord()
}

registerPresence({
  type: TYPE,
  label: 'Aboard a vessel',
  from: (r) => {
    const at = r.at && typeof r.at === 'object' ? (r.at as Record<string, unknown>) : {}
    if (typeof r.vessel !== 'string' || !r.vessel || typeof r.layer !== 'string' || !r.layer) return null
    return new Aboard(r.vessel, { layer: r.layer, at: { x: Number(at.x) || 0, y: Number(at.y) || 0 } })
  }
})
