import { Bond, Forms } from '@shared/game/components'
import type { GameSave } from '@shared/game/save'
import { gameCatalog } from '../../../modules/game/characters'
import { enterInterior, leaveInterior } from '../interiors'
import { Containment } from '@shared/game/components'
import { npcs } from '../npcs'
import { saveInPlay } from '../playLayer'
import { saves } from '../saves'
import { WorldError } from '../store'
import { locateBody, moverFor, type FoundBody } from './body'
import { releaseFrom, sealInto } from './containment'
import './sites/beings'
import './sites/sheet'
import './sites/npc'
import './manifests/item'
import './manifests/character'

function playing(world: string): GameSave {
  const save = saveInPlay(world, true)
  if (!save) throw new WorldError('There is no game in play for this world.')
  return save
}

function found(save: GameSave, uid: string): FoundBody {
  const body = locateBody(save, uid, gameCatalog())
  if (!body) throw new WorldError('That body is not in this game.')
  return body
}

function written(world: string, save: GameSave): GameSave {
  const out = saves.write(save)
  npcs.emit('changed', world)
  return out
}

export function changeForm(world: string, uid: string, form: string | null): GameSave {
  const save = playing(world)
  const body = found(save, uid)
  const forms = body.body.comp(Forms)
  if (!forms) throw new WorldError('That body has no forms.')
  const before = forms.manifest
  const done = form ? forms.shift(form) : forms.revert()
  if (done !== true) throw new WorldError(done)
  const after = forms.manifest
  if (after === before) return written(world, body.keep(save))
  const mover = moverFor(after)
  if (!mover) throw new WorldError(`Nothing knows how to make it a ${after}.`)
  if (body.holder) forms.holder = body.holder
  const placed = mover.place(save, body.parts(), { world, near: body.standing(), holder: forms.holder, catalog: gameCatalog() })
  return written(world, body.detach(placed))
}

export function sealBeing(world: string, vessel: string, target: string): GameSave {
  return written(world, sealInto(playing(world), vessel, target))
}

export function releaseBeing(world: string, vessel: string, uid: string): GameSave {
  return written(world, releaseFrom(playing(world), vessel, uid))
}

function bondIn(body: FoundBody, uid: string): Bond {
  const bond = body.body.comps.find((c): c is Bond => c instanceof Bond && c.uid === uid)
  if (!bond) throw new WorldError('That bond is not on this body.')
  return bond
}

export function callBond(world: string, host: string, uid: string, out: boolean): GameSave {
  const save = playing(world)
  const body = found(save, host)
  const bond = bondIn(body, uid)
  if (out) {
    if (bond.out) throw new WorldError(`${bond.title} is already out.`)
    if (!bond.canStepOut) throw new WorldError(`${bond.title} cannot step out.`)
    const mover = moverFor('character')
    if (!mover) throw new WorldError('Nothing knows how to stand it on the map.')
    const parts = { uid: bond.innerUid, name: bond.title, image: bond.image, comps: bond.release() }
    const placed = mover.place(save, parts, { world, near: body.standing(), holder: body.holder, catalog: gameCatalog() })
    return written(world, body.keep(placed))
  }
  if (!bond.out) throw new WorldError(`${bond.title} is already inside.`)
  const inner = locateBody(save, bond.innerUid, gameCatalog())
  if (!inner) {
    bond.absorb(bond.innerComps().map((c) => c.toJSON()))
    return written(world, body.keep(save))
  }
  bond.absorb(inner.parts().comps)
  return written(world, body.keep(inner.detach(save)))
}

export function enterContainer(world: string, uid: string): GameSave {
  const save = playing(world)
  const host = found(save, uid)
  const container = host.body.comp(Containment)
  const entrance = host.standing()
  if (!container?.interiorMap || !entrance) throw new WorldError('There is no entrance here.')
  return written(world, enterInterior(save, uid, entrance, container.interiorMap, container.interiorPlace))
}

export function exitContainer(world: string): GameSave {
  const save = playing(world)
  const visit = save.interior
  if (!visit || save.voyages?.[visit.host]) throw new WorldError('There is no container to exit.')
  return written(world, leaveInterior(save, visit.host, visit.entrance))
}

export function invokeBinding(world: string, uid: string, subject: string): string {
  const save = playing(world)
  const host = found(save, uid)
  const container = host.body.comp(Containment)
  if (!container?.spendWish(subject, gameCatalog())) throw new WorldError('No service is available.')
  written(world, host.keep(save))
  return container.binding
}
