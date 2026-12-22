import { hasMethods } from './hasMethods'

/**
 * What an inventory or an equipment slot holds. Copies of one template stack together;
 * an individual never stacks. Callers ask; they never check which one they hold.
 */
export interface Carried<Self = unknown, Unique = Self> {
  readonly id: string
  readonly count: number
  /** What it stacks under, or null when it never stacks. */
  stackKey(): string | null
  stacksWith(other: Carried<Self, Unique>): boolean
  /** Takes `count` off as a separate item (state and pieces kept). All of it detaches it from where it is. */
  split(count: number): Self | null
  /** One individual of this: itself if it already is one, otherwise one split off and made unique in the same place. Null when there is no room. */
  identify(): Unique | null
}

export const isCarriedThing = <T>(value: T): value is T & Carried => hasMethods(value, 'stackKey', 'stacksWith', 'split', 'identify')
