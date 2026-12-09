import { registerPresence, type Presence, type PresenceRecord } from '../presence'

const TYPE = 'nowhere'

/** Not anywhere in play: retired, dormant, or waiting to be placed. */
class Nowhere implements Presence {
  readonly type = TYPE

  container(): string | null {
    return null
  }

  at(): string {
    return 'nowhere'
  }

  toRecord(): PresenceRecord {
    return { type: TYPE }
  }
}

/** The presence a Being falls back to when its stored one can no longer be read. */
export function nowhere(): PresenceRecord {
  return new Nowhere().toRecord()
}

registerPresence({ type: TYPE, label: 'Nowhere', from: () => new Nowhere() })
