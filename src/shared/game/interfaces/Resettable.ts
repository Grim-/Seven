import { hasMethods } from './hasMethods'

/** Has state that can go back to how it started: full health, locked again, an emptied chest that fills anew. */
export interface Resettable {
  reset(): void
}

export const isResettable = <T>(value: T): value is T & Resettable => hasMethods(value, 'reset')
