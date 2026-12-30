export interface Whereabouts {
  world: string
  worldName: string
  save: string
  saveName: string
  map: string | null
  mapName: string | null
  place: string | null
  placeName: string | null
  when: string | null
}

export interface Destination {
  world: string
  worldName: string
  map: string
  mapName: string
  place: string
  placeName: string
}

/** Someone or something in a World whether or not it is running: an NPC, a character placed in it, or a thing on one of its maps. */
export interface WorldActor {
  /** The id the runtime resolves: `<world>/npc/<id>` for an NPC, the sheet id for a character, `placedKey` for a thing on a map. */
  id: string
  name: string
  world: string
  worldName: string
  /** What it is, in a word or two ("NPC", "Trigger"). */
  what: string
  /** The map it is part of; left out for people, who move about. */
  mapName?: string
}

export const destinationKey = (d: Pick<Destination, 'world' | 'map' | 'place'>): string => JSON.stringify([d.world, d.map, d.place])
