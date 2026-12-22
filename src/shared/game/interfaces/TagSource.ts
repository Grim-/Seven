import { hasMethods } from './hasMethods'

/** Gives its holder tags while it applies (an active class, trait or buff). */
export interface TagSource {
  grantedTags(): string[]
}

export const isTagSource = <T>(value: T): value is T & TagSource => hasMethods(value, 'grantedTags')
