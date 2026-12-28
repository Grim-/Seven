import type { GameEntity } from '../game/core'
import type { GameSave } from '../game/save'
import type { WorldMapUse, WorldSpot } from '../maps'
import type { CharacterSheet } from '../types'

/** Whose knowledge is being read, and what the sources may read it from: the save and the maps' outlines, never whole maps. */
export interface MapReader {
  world: string
  /** The reader's actor id. */
  reader: string
  save: GameSave
  /** The reader as an entity, with what they hold and wear; null when they have no body. */
  body: GameEntity | null
  /** Optional placed map object currently being consulted (such as a wall map or cartographer's table). */
  chartThing?: GameEntity | null
  /** The reader's sheet with what they hold in this game (relationships, knowledge); null when they have none. */
  sheet: CharacterSheet | null
  /** How the world uses each of its maps, as outlines (no chunks). */
  uses: readonly WorldMapUse[]
  /** Where an actor stands on the world's maps; null when they stand on none. */
  standing(actor: string): WorldSpot | null
  /** The region an actor stands in, from the chunk under them; null when none. */
  regionOf(actor: string): string | null
  /** The places an actor is at, and the places those sit inside. */
  placesOf(actor: string): string[]
}
