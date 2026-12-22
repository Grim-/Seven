import { hasMethods } from './hasMethods'

/** A piece that makes what it is on act on its own (sail, walk, change form, hold someone), so a placed object carrying it spawns as a being in play. */
export interface Animate {
  animates(): true
}

export const isAnimate = <T>(value: T): value is T & Animate => hasMethods(value, 'animates')
