import { hasMethods } from './hasMethods'

/** Travels on its own, planning how long a distance takes over a kind of ground. */
export interface Mover {
  plan(distance: number, traversal: string | null): unknown
}

export const isMover = <T>(value: T): value is T & Mover => hasMethods(value, 'plan')
