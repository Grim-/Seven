import { hasMethods } from './hasMethods'

/** Gives its holder standing in a faction: a rank and the powers that come with it. */
export interface Authority<Resolved = unknown> {
  resolved(): Resolved
}

export const isAuthority = <T>(value: T): value is T & Authority => hasMethods(value, 'resolved')
