import { beingOf, moveBeing, nowhere, removeBeing } from '@shared/game/beings'
import { Containment, interactionPoint } from '@shared/game/components'
import { GameEntity, type ComponentRecord } from '@shared/game/core'
import type { GameSave } from '@shared/game/save'
import { contest, rollCheck } from '@shared/game/rules'
import { rollDie } from '@shared/storyRolls'
import { gameCatalog } from '../../../modules/game/characters'
import { WorldError, worlds } from '../store'
import { locateBody, restoreBody, type FoundBody } from './body'
import type { WorldSpot } from '@shared/maps'

const STEP = 40

const holds = (comps: ComponentRecord[], uid: string): boolean => comps.some((c) => c.uid === uid || holds(c.comps ?? [], uid))

function vesselOf(found: FoundBody): Containment {
  const vessel = found.body.comp(Containment)
  if (!vessel) throw new WorldError('That cannot hold anyone.')
  return vessel
}

function inReach(from: WorldSpot | null, to: WorldSpot | null, reach: number): boolean {
  if (!from || !to || from.map !== to.map || from.layer !== to.layer) return false
  return reach <= 0 || Math.hypot(from.at.x - to.at.x, from.at.y - to.at.y) <= reach
}

export function sealInto(save: GameSave, vesselUid: string, targetUid: string): GameSave {
  const catalog = gameCatalog()
  const vesselBody = locateBody(save, vesselUid, catalog)
  if (!vesselBody) throw new WorldError('That vessel is not in this game.')
  const vessel = vesselOf(vesselBody)
  const target = locateBody(save, targetUid, catalog)
  const home = target?.home() ?? null
  if (!target || !home || !(target.body instanceof GameEntity)) throw new WorldError('Only a being standing on the map can be sealed.')
  const being = target.body
  if (save.interior?.host === targetUid) throw new WorldError('Leave the interior before sealing it.')
  if (targetUid === vesselUid || holds(being.toRecord().comps, vesselUid)) throw new WorldError(`${being.name} is carrying the vessel itself.`)
  const spot = target.standing()
  const actor = target.actor()
  const overrides = spot && actor ? worlds.outlineUse(save.world, spot.map)?.tokenInteractions?.[actor] : undefined
  const point = spot && interactionPoint(spot.at, [...being.comps, ...(overrides ?? [])], { id: 'seal', key: 'seal:' + vesselUid })
  if (!inReach(vesselBody.standing(), spot && point ? { ...spot, at: point } : null, vessel.reach)) throw new WorldError(`${being.name} is too far away.`)
  const ok = vessel.accepts(being)
  if (ok !== true) throw new WorldError(`Cannot seal ${being.name}: ${ok}.`)
  const check = vessel.sealCheck ? catalog.check(vessel.sealCheck) : null
  if (check && contest(rollCheck(being, check, rollDie), { dc: vessel.sealDc }).passed) throw new WorldError(`${being.name} resisted the seal.`)
  const parts = target.parts()
  vessel.seal({ uid: being.uid, name: parts.name, image: parts.image, record: being.toRecord(), home })
  return vesselBody.keep(target.detach(save))
}

export function releaseFrom(save: GameSave, vesselUid: string, uid: string): GameSave {
  const catalog = gameCatalog()
  const vesselBody = locateBody(save, vesselUid, catalog)
  if (!vesselBody) throw new WorldError('That vessel is not in this game.')
  const vessel = vesselOf(vesselBody)
  const near = vesselBody.standing()
  if (!near) throw new WorldError('There is nowhere on the map to let it out.')
  const sealed = vessel.release(uid)
  if (!sealed) throw new WorldError('Nobody like that is sealed inside.')
  const at = { x: near.at.x + STEP, y: near.at.y }
  if (!sealed.home) throw new WorldError('This being has no place to return to.')
  return vesselBody.keep(restoreBody(save, sealed, sealed.home, { ...near, at }))
}

interface BreakContext {
  save: GameSave
  uid: string
  container: Containment
  near: WorldSpot | null
}

const breakPolicies = new Map<string, (ctx: BreakContext) => GameSave>()

export function registerBreakPolicy(id: string, apply: (ctx: BreakContext) => GameSave): void {
  breakPolicies.set(id, apply)
}

registerBreakPolicy('trap', ({ save, uid }) => moveBeing(save, uid, nowhere()))
registerBreakPolicy('destroy', ({ save, uid }) => removeBeing(save, uid))
registerBreakPolicy('release', ({ save, uid, container, near }) => {
  if (!near) throw new WorldError('There is no place to release the occupants.')
  let next = removeBeing(save, uid)
  for (const [i, sealed] of container.sealed.entries()) {
    if (!sealed.home) throw new WorldError('The occupant has no home.')
    next = restoreBody(next, sealed, sealed.home, { ...near, at: { x: near.at.x + STEP * (i + 1), y: near.at.y } })
  }
  return next
})

export function destroyBeing(save: GameSave, uid: string): GameSave {
  if (save.interior?.host === uid) throw new WorldError('Leave the interior before removing it.')
  if (!beingOf(save, uid)) return save
  const body = locateBody(save, uid, gameCatalog())
  const container = body?.body.comp(Containment)
  if (!body || !container?.sealed.length) return removeBeing(save, uid)
  const policy = breakPolicies.get(String(container.params.onVesselDestroyed))
  if (!policy) throw new WorldError('Unknown destruction policy.')
  return policy({ save, uid, container, near: body.standing() })
}
