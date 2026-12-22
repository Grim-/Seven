import type { GameEntity } from '../core/GameEntity'
import { hasMethods } from './hasMethods'

/** What someone standing at a lock can know about it. */
export interface LockInfo {
  dc: number
  skill: string
  keyItemId: string
  hasKey: boolean
  breakable: boolean
  lockedMessage: string
}

/** Something that can be locked: a chest, a door, a gate. Whatever it guards asks it before opening. */
export interface Lock {
  isLocked(): boolean
  /** What `actor` can see of it: how hard it is, which key fits, whether they hold that key. */
  lockInfo(actor: GameEntity): LockInfo
}

export const isLock = <T>(value: T): value is T & Lock => hasMethods(value, 'isLocked', 'lockInfo')
