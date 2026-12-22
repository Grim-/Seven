import { hasMethods } from './hasMethods'

/** Has a fallen state (dead, broken) that can be lifted: revived, repaired. */
export interface Restorable {
  isFallen(): boolean
  canRestore(): boolean
  restore(fraction: number, cause: string): boolean
}

export const isRestorable = <T>(value: T): value is T & Restorable => hasMethods(value, 'isFallen', 'canRestore', 'restore')
