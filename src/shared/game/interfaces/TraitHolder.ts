import { hasMethods } from './hasMethods'

/** Holds traits, granted and removed by id. */
export interface TraitHolder {
  hasActive(id: string): boolean
  removeById(id: string, reason?: string): boolean
}

export const isTraitHolder = <T>(value: T): value is T & TraitHolder => hasMethods(value, 'hasActive', 'removeById')
