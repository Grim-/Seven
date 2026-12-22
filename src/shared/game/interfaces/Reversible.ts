import { hasMethods } from './hasMethods'
import type { Reversal } from './Reversal'

/** Has set states on its holder that it can take back (burnt, frozen, cursed). */
export interface Reversible {
  reversals(): Reversal[]
}

export const isReversible = <T>(value: T): value is T & Reversible => hasMethods(value, 'reversals')
