import { hasMethods } from './hasMethods'

/** Takes on other forms and goes back. */
export interface Shapeshifter {
  shift(id: string): true | string
  revert(overflow?: number): true | string
}

export const isShapeshifter = <T>(value: T): value is T & Shapeshifter => hasMethods(value, 'shift', 'revert')
