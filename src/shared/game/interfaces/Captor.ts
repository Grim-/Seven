import { hasMethods } from './hasMethods'

/** Holds other beings inside it, which it can let out (a jar, a bond, a soul gem). */
export interface Captor {
  /** Uids of the beings held now. */
  holding(): string[]
}

export const isCaptor = <T>(value: T): value is T & Captor => hasMethods(value, 'holding')
