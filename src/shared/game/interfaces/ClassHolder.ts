import { hasMethods } from './hasMethods'

/** Holds classes at levels, each active or restricted. */
export interface ClassHolder {
  hasClass(id: string, opts?: { minLevel?: number; activeOnly?: boolean }): boolean
  classLevel(id: string): number
  isClassActive(id: string): boolean
}

export const isClassHolder = <T>(value: T): value is T & ClassHolder => hasMethods(value, 'hasClass', 'classLevel', 'isClassActive')
