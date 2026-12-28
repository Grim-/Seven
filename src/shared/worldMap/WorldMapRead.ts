import type { HeardEvent } from './HeardEvent'
import type { KnownMap } from './KnownMap'
import type { KnownPerson } from './KnownPerson'
import type { KnownPlace } from './KnownPlace'
import type { KnownRegion } from './KnownRegion'

/** What one reader knows of a world's maps: the one answer the world map is drawn from. */
export interface WorldMapRead {
  world: string
  /** The actor whose knowledge this is. */
  reader: string
  maps: KnownMap[]
  regions: KnownRegion[]
  places: KnownPlace[]
  people: KnownPerson[]
  events: HeardEvent[]
}
