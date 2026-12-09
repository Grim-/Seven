import type { GameSave } from '@shared/game/save'
import { gameCatalog } from '../../../modules/game/characters'
import { npcs } from '../npcs'
import { saveInPlay } from '../playLayer'
import { saves } from '../saves'
import { WorldError } from '../store'
import { locateBody, moverFor } from './body'
import './sites/sheet'
import './sites/npc'
import './manifests/item'
import './manifests/character'

export function changeForm(world: string, uid: string, form: string | null): GameSave {
  const save = saveInPlay(world, true)
  if (!save) throw new WorldError('There is no game in play for this world.')
  const catalog = gameCatalog()
  const found = locateBody(save, uid, catalog)
  if (!found) throw new WorldError('That body is not in this game.')
  const before = found.forms.manifest
  const done = form ? found.forms.shift(form) : found.forms.revert()
  if (done !== true) throw new WorldError(done)
  const after = found.forms.manifest
  if (after === before) {
    const kept = saves.write(found.keep(save))
    npcs.emit('changed', world)
    return kept
  }
  const mover = moverFor(after)
  if (!mover) throw new WorldError(`Nothing knows how to make it a ${after}.`)
  if (found.holder) found.forms.holder = found.holder
  const near = found.standing()
  const parts = found.parts()
  const placed = mover.place(save, parts, { world, near, holder: found.forms.holder, catalog })
  const written = saves.write(found.detach(placed))
  npcs.emit('changed', world)
  return written
}
