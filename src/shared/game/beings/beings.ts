import type { GameSave } from '../save'
import type { BeingRecord } from './being'
import { presenceOf, type PresenceRecord } from './presence'

/** A change to a save's Beings that would break one of their rules. Nothing is changed when this is thrown. */
export class BeingError extends Error {}

export function beingOf(save: GameSave, uid: string): BeingRecord | null {
  return save.beings?.[uid] ?? null
}

export function allBeings(save: GameSave): BeingRecord[] {
  return Object.values(save.beings ?? {})
}

/** The Beings directly inside `container` (held by it, sealed in it, aboard it…). */
export function beingsIn(save: GameSave, container: string): BeingRecord[] {
  return allBeings(save).filter((b) => presenceOf(b.presence)?.container() === container)
}

/**
 * Checks that `uid` may take `record` as its presence:
 * the type is known, any Being it sits inside exists, and following containers never leads back to `uid`.
 */
function checkPresence(save: GameSave, uid: string, record: PresenceRecord): PresenceRecord {
  const presence = presenceOf(record)
  if (!presence) throw new BeingError(`"${String(record?.type)}" is not a place a being can be.`)
  const seen = new Set<string>()
  let container = presence.container()
  while (container) {
    if (container === uid) throw new BeingError('A being cannot end up inside itself.')
    if (seen.has(container)) throw new BeingError('These beings are already inside each other.')
    seen.add(container)
    const holder = beingOf(save, container)
    if (!holder) throw new BeingError(`There is no being "${container}" to be inside.`)
    container = presenceOf(holder.presence)?.container() ?? null
  }
  return presence.toRecord()
}

const withBeing = (save: GameSave, being: BeingRecord): GameSave => ({ ...save, beings: { ...(save.beings ?? {}), [being.entity.uid]: being } })

/** Adds a Being, or replaces the one with the same uid. */
export function putBeing(save: GameSave, being: BeingRecord): GameSave {
  return withBeing(save, { entity: being.entity, presence: checkPresence(save, being.entity.uid, being.presence) })
}

/** Moves a Being to a new presence. */
export function moveBeing(save: GameSave, uid: string, presence: PresenceRecord): GameSave {
  const being = beingOf(save, uid)
  if (!being) throw new BeingError(`There is no being "${uid}".`)
  return withBeing(save, { ...being, presence: checkPresence(save, uid, presence) })
}

/** Removes a Being. Refused while anything is inside it, so nothing is left pointing at a missing container. */
export function removeBeing(save: GameSave, uid: string): GameSave {
  if (!beingOf(save, uid)) return save
  const inside = beingsIn(save, uid)
  if (inside.length) throw new BeingError(`${inside.length} other being${inside.length === 1 ? ' is' : 's are'} still inside it. Move them first.`)
  const { [uid]: _gone, ...rest } = save.beings ?? {}
  return { ...save, beings: rest }
}
