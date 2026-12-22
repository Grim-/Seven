import type { GameEntity } from '../core/GameEntity'
import { hasMethods } from './hasMethods'

/** Has a mind of its own that can talk, and says whether a viewer knows it is there. */
export interface Speaker {
  revealed(viewer: GameEntity | null): boolean
}

export const isSpeaker = <T>(value: T): value is T & Speaker => hasMethods(value, 'revealed')
