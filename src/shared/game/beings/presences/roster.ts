import { registerPresence, type Presence, type PresenceRecord } from '../presence'

const TYPE = 'roster'

/** A character in the world's cast, at a place (theatre of mind) rather than placed on a map. */
class OnRoster implements Presence {
  readonly type = TYPE

  constructor(readonly where: string) {}

  container(): string | null {
    return null
  }

  at(): string {
    return this.where ? `at ${this.where}` : 'in the cast'
  }

  toRecord(): PresenceRecord {
    return { type: TYPE, where: this.where }
  }
}

export function onRoster(where: string): PresenceRecord {
  return new OnRoster(where).toRecord()
}

registerPresence({ type: TYPE, label: 'In the cast', from: (r) => new OnRoster(typeof r.where === 'string' ? r.where : '') })
