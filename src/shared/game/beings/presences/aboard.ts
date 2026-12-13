import type { Point } from '../../../shapes'
import { registerPresence, type Presence, type PresenceRecord } from '../presence'

const TYPE = 'aboard'

/** Aboard a vessel Being, at a point in the vessel's interior. */
class Aboard implements Presence {
  readonly type = TYPE

  constructor(
    readonly vessel: string,
    readonly point: Point
  ) {}

  deckPoint(): Point { return this.point }

  container(): string | null {
    return this.vessel
  }

  at(): string {
    return `aboard ${this.vessel}`
  }

  toRecord(): PresenceRecord {
    return { type: TYPE, vessel: this.vessel, at: { x: this.point.x, y: this.point.y } }
  }
}

export function aboard(vessel: string, at: Point): PresenceRecord {
  return new Aboard(vessel, at).toRecord()
}

registerPresence({
  type: TYPE,
  label: 'Aboard a vessel',
  from: (r) => {
    const at = r.at && typeof r.at === 'object' ? (r.at as Record<string, unknown>) : {}
    if (typeof r.vessel !== 'string' || !r.vessel) return null
    return new Aboard(r.vessel, { x: Number(at.x) || 0, y: Number(at.y) || 0 })
  }
})
