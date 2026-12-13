import type { Point } from '../../../shapes'
import { registerPresence, type Presence, type PresenceRecord } from '../presence'

const TYPE = 'map'

/** On a map as a token or prop. */
class OnMap implements Presence {
  readonly type = TYPE

  constructor(
    readonly map: string,
    readonly point: Point
  ) {}

  spot() {
    return { map: this.map, at: this.point }
  }

  container(): string | null {
    return null
  }

  at(): string {
    return `on ${this.map} at ${Math.round(this.point.x)}, ${Math.round(this.point.y)}`
  }

  toRecord(): PresenceRecord {
    return { type: TYPE, map: this.map, at: { x: this.point.x, y: this.point.y } }
  }
}

export function onMap(map: string, at: Point): PresenceRecord {
  return new OnMap(map, at).toRecord()
}

registerPresence({
  type: TYPE,
  label: 'On a map',
  from: (r) => {
    const at = r.at && typeof r.at === 'object' ? (r.at as Record<string, unknown>) : {}
    if (typeof r.map !== 'string' || !r.map || typeof at.x !== 'number' || typeof at.y !== 'number') return null
    if (!Number.isFinite(at.x) || !Number.isFinite(at.y)) return null
    return new OnMap(r.map, { x: at.x, y: at.y })
  }
})
