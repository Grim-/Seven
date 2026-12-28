import type { WorldSpot } from '../../../maps'
import type { Point } from '../../../shapes'
import { registerPresence, type Presence, type PresenceRecord } from '../presence'

const TYPE = 'map'

/** On a map as a token or prop: in one of its map layers. */
class OnMap implements Presence {
  readonly type = TYPE

  constructor(
    readonly map: string,
    readonly layer: string,
    readonly point: Point
  ) {}

  spot(): WorldSpot {
    return { map: this.map, layer: this.layer, at: this.point }
  }

  container(): string | null {
    return null
  }

  at(): string {
    return `on ${this.map} at ${Math.round(this.point.x)}, ${Math.round(this.point.y)}`
  }

  toRecord(): PresenceRecord {
    return { type: TYPE, map: this.map, layer: this.layer, at: { x: this.point.x, y: this.point.y } }
  }
}

export function onMap(spot: WorldSpot): PresenceRecord {
  return new OnMap(spot.map, spot.layer, spot.at).toRecord()
}

registerPresence({
  type: TYPE,
  label: 'On a map',
  from: (r) => {
    const at = r.at && typeof r.at === 'object' ? (r.at as Record<string, unknown>) : {}
    if (typeof r.map !== 'string' || !r.map || typeof r.layer !== 'string' || !r.layer || typeof at.x !== 'number' || typeof at.y !== 'number') return null
    if (!Number.isFinite(at.x) || !Number.isFinite(at.y)) return null
    return new OnMap(r.map, r.layer, { x: at.x, y: at.y })
  }
})
