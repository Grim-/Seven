import { SignalBus } from '@shared/game/core'
import type { GameSave } from '@shared/game/save'
import type { LeaveWorldPayload } from '@shared/game/signals/payloads/LeaveWorldPayload'

/** Someone gone from a save. Each system that keeps something of theirs there replaces `save` with one that has let go of it. */
export interface Left {
  payload: LeaveWorldPayload
  save: GameSave
}

/** Emits `OnLeaveWorld` while they are still in the save, so what hears it can act there. */
export const leaving = new SignalBus<LeaveWorldPayload>()

/** Emits `OnLeaveWorld` once they are going, for each system to let go of them. Everything it changes is written together. */
export const left = new SignalBus<Left>()
