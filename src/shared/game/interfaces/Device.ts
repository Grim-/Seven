import { hasMethods } from './hasMethods'

/** Something carried or innate that only works in the right place: worn, or anywhere on its holder when it need not be worn. */
export interface Device {
  usable(): boolean
}

export const isDevice = <T>(value: T): value is T & Device => hasMethods(value, 'usable')
