import { hasMethods } from './hasMethods'

/** Runs a list of effects when fired. */
export interface Fires<Ctx = never> {
  fire(lane: string, ctx: Ctx): void
}

export const isFires = <T>(value: T): value is T & Fires => hasMethods(value, 'fire')
