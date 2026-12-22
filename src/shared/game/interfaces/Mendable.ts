import { hasMethods } from './hasMethods'

/** Loses health and can get it back: healing, mending, patching up. */
export interface Mendable {
  health(): { now: number; max: number }
  mend(amount: number, cause: string): number
}

export const isMendable = <T>(value: T): value is T & Mendable => hasMethods(value, 'health', 'mend')
