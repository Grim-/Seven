import type { ComponentDef } from '../core/registry'
import { hasMethods } from './hasMethods'

/** An effect that knows the effect undoing it (set a flag → clear it, apply a buff → remove it). */
export interface Invertible {
  inverse(): { label: string; undo: ComponentDef } | null
}

export const isInvertible = <T>(value: T): value is T & Invertible => hasMethods(value, 'inverse')
