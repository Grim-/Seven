import { hasMethods } from './hasMethods'

/** One effect: does its part when the effects holding it fire. */
export interface Handles<Event = never> {
  handle(event: Event): void
}

export const isHandles = <T>(value: T): value is T & Handles => hasMethods(value, 'handle')
