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

/** Someone who exists in a World whether or not it is running: a World NPC, or a character placed in it. */
export interface WorldActor {
  /** Actor id the runtime resolves (`<world>/npc/<id>` for an NPC, the sheet id for a character). */
  id: string
  name: string
  world: string
  worldName: string
  source: 'npc' | 'character'
}

export const destinationKey = (d: Pick<Destination, 'world' | 'map' | 'place'>): string => JSON.stringify([d.world, d.map, d.place])
