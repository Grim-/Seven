import { hasMethods } from './hasMethods'

/** A pool that fills and drains up to a maximum (mana, stamina, charges). */
export interface Pool {
  max(): number
  change(amount: number): number
}

export const isPool = <T>(value: T): value is T & Pool => hasMethods(value, 'max', 'change')
