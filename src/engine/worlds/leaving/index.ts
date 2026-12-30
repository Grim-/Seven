import type { GameSave } from '@shared/game/save'
import { OnLeaveWorld } from '@shared/game/signals/movement/OnLeaveWorld'
import { LeaveWorldPayload } from '@shared/game/signals/payloads/LeaveWorldPayload'
import { saves } from '../saves'
import { leaving, left } from './bus'

const payloadOf = (save: GameSave, who: string): LeaveWorldPayload => LeaveWorldPayload.of({ who, world: save.world, save: save.id })

/** Those being told they are leaving right now: a reaction that takes them out again doesn't tell them twice. */
const beingTold = new Set<string>()

/** Tells someone in a save that they are leaving it. */
export function sayLeaving(saveId: string, who: string): void {
  const key = `${saveId}:${who}`
  if (beingTold.has(key)) return
  beingTold.add(key)
  try {
    leaving.emit(OnLeaveWorld.id, payloadOf(saves.get(saveId), who))
  } finally {
    beingTold.delete(key)
  }
}

/** Has every system let go of someone in a save. */
export function letGo(saveId: string, who: string): GameSave {
  const save = saves.get(saveId)
  const news = { payload: payloadOf(save, who), save }
  left.emit(OnLeaveWorld.id, news)
  return saves.write(news.save)
}

/** Someone leaves a save: they hear it first, then every system lets go of them. */
export function leaveSave(saveId: string, who: string): GameSave {
  sayLeaving(saveId, who)
  return letGo(saveId, who)
}
