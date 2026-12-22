import { hasMethods } from './hasMethods'

/** Belongs to someone: the faction that owns it, or null when nobody does. */
export interface Owned {
  ownedBy(): string | null
}

export const isOwned = <T>(value: T): value is T & Owned => hasMethods(value, 'ownedBy')
