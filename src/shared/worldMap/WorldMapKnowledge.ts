import type { HeardEvent } from './HeardEvent'
import type { KnownMap } from './KnownMap'
import type { KnownPerson } from './KnownPerson'
import type { KnownPlace } from './KnownPlace'
import type { KnownRegion } from './KnownRegion'
import type { WorldMapRead } from './WorldMapRead'

/**
 * What knowledge sources write into, kept consistent: each thing once, knowing more of it only adds (a map once revealed
 * stays revealed, a region's ground once known stays known, someone seen live beats last seen). Knowing someone is on a
 * map never makes the map known: they show, and the map stays as the reader knows it.
 */
export class WorldMapKnowledge {
  private readonly maps = new Map<string, KnownMap>()
  private readonly regions = new Map<string, KnownRegion>()
  private readonly places = new Map<string, KnownPlace>()
  private readonly people = new Map<string, KnownPerson>()
  private readonly events = new Map<string, HeardEvent>()

  constructor(
    readonly world: string,
    readonly reader: string
  ) {}

  knowMap(map: string, revealed = false): void {
    const had = this.maps.get(map)
    this.maps.set(map, { map, revealed: revealed || Boolean(had?.revealed) })
  }

  knowRegion(key: string, ground = false): void {
    const had = this.regions.get(key)
    this.regions.set(key, { key, ground: ground || Boolean(had?.ground) })
  }

  knowPlace(key: string): void {
    if (!this.places.has(key)) this.places.set(key, { key })
  }

  /** Someone the reader knows of; where they are seen live, that wins over where they were last seen. */
  knowPerson(person: KnownPerson): void {
    const had = this.people.get(person.who)
    if (had && (had.state === 'live' || person.state !== 'live')) return
    this.people.set(person.who, person)
  }

  hearEvent(id: string): void {
    if (!this.events.has(id)) this.events.set(id, { id })
  }

  read(): WorldMapRead {
    return {
      world: this.world,
      reader: this.reader,
      maps: [...this.maps.values()],
      regions: [...this.regions.values()],
      places: [...this.places.values()],
      people: [...this.people.values()],
      events: [...this.events.values()]
    }
  }
}
