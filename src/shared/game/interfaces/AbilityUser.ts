import type { Component } from '../core/Component'
import { hasMethods } from './hasMethods'

/** Knows abilities, granted by something and taken back with it. */
export interface AbilityUser {
  find(id: string): Component | null
  revokeFrom(grantedBy: string): Component[]
}

export const isAbilityUser = <T>(value: T): value is T & AbilityUser => hasMethods(value, 'find', 'revokeFrom')
