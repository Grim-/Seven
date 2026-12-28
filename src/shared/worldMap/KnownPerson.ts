import type { MapSpot } from '../maps'

/** Seen where they are now, or kept where they were last seen. */
export type Whereabouts = 'live' | 'lastSeen'

/** Someone the reader knows of, and where the reader knows them to be. */
export interface KnownPerson {
  /** Their actor id. */
  who: string
  /** The map they are on; null when the reader doesn't know. */
  map: string | null
  /** The map layer and point there; null when the reader doesn't know. */
  spot: MapSpot | null
  region: string | null
  state: Whereabouts
  /** The world time they were last seen; null while live. */
  seenAt: number | null
}
