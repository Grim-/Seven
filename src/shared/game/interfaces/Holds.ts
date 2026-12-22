import type { Component } from '../core/Component'
import { hasMethods } from './hasMethods'

/** Keeps items: spends them, swaps them in place, and says whether another fits. */
export interface Holds {
  hasRoomBeside(): boolean
  placeBeside(beside: Component, item: Component): void
  spend(item: Component, count: number): void
}

export const isHolds = <T>(value: T): value is T & Holds => hasMethods(value, 'hasRoomBeside', 'placeBeside', 'spend')
