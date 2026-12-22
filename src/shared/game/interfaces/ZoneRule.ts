import { hasMethods } from './hasMethods'

/** A rule for the area it is on (a region or a place). A place's rule can stand in for the region's of the same kind, and each says what it means for the agent running the scene. */
export interface ZoneRule<Stack = never> {
  /** Whether this rule on a place replaces the region's rule of the same kind, rather than adding to it. */
  overridesRegion(): boolean
  /** Short notes for the agent running the scene. */
  zoneNotes(stack: Stack): string[]
}

export const isZoneRule = <T>(value: T): value is T & ZoneRule => hasMethods(value, 'overridesRegion', 'zoneNotes')
