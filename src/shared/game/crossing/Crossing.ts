import type { EffectOutcome, PlacedRef } from '../../effects'
import type { DestinationRecord } from './Destination'

/** Some people going from where they are to somewhere else, without walking there. */
export interface Crossing {
  who: string[]
  to: DestinationRecord
  /** What sends them, in a few words (a door's name, a board's title, an agent). */
  by: string
  /** The placed thing they use, when it isn't the destination's own door. */
  thing?: PlacedRef
  /** How long the way takes; left out, what the way itself says. */
  seconds?: number
}

export interface CrossedPerson {
  who: string
  /** The map they now stand on; null when they are in a scene. */
  map: string | null
}

export interface Crossed {
  state: 'crossed'
  /** Names it, to take it back. */
  id: string
  people: CrossedPerson[]
  /** The map the first of them stands on; null when they are in a scene. */
  map: string | null
  /** The Place they are at. */
  place: string | null
  seconds: number
  /** Where they went, in a few words. */
  to: string
  /** What anything that heard of it did or has to show. */
  outcome: EffectOutcome
}

export interface Refused {
  state: 'refused'
  reason: string
}

/** Waiting on something that heard of it; nobody has moved. */
export interface Held {
  state: 'held'
  id: string
}

export type CrossingEnd = Crossed | Refused
export type CrossingResult = CrossingEnd | Held
