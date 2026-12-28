import type { MapSpot } from '../../maps'
import { hasMethods } from './hasMethods'

/** Has a space of its own to go into: a deck, the inside of a lamp. */
export interface Boardable {
  /** The map of that space and where those going in stand: a spot, else a place on it. Null when there is none. */
  spaceInside(): { map: string; spot: MapSpot | null; place: string } | null
}

export const isBoardable = <T>(value: T): value is T & Boardable => hasMethods(value, 'spaceInside')
