import { hasMethods } from './hasMethods'

/** Carries a crew and passengers between ports. */
export interface Carrier {
  port(uid: string): unknown
}

export const isCarrier = <T>(value: T): value is T & Carrier => hasMethods(value, 'port')
