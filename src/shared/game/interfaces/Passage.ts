import { hasMethods } from './hasMethods'

/** A way into a place: how long getting there takes, and whether it is sealed. */
export interface Passage {
  travelTime(): number
  /** Why the way is sealed for these flags, or null when it is open. */
  sealedFor(flags: Record<string, string | number | boolean>): string | null
}

export const isPassage = <T>(value: T): value is T & Passage => hasMethods(value, 'travelTime', 'sealedFor')
