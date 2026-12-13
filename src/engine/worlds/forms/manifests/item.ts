import { Forms, Inventory, Item, UniqueItem } from '@shared/game/components'
import { GameEntity, restoreComponent } from '@shared/game/core'
import { keepSheet } from '../sites/sheet'
import { findSheet, getSheet } from '../../../library/sheets'
import { WorldError } from '../../store'
import { registerManifestMover } from '../body'

registerManifestMover('item', {
  place(save, parts, { holder, catalog }) {
    const live = parts.comps.map((r) => restoreComponent(r)).filter((c) => c !== null)
    const forms = live.find((c): c is Forms => c instanceof Forms)
    const shell = forms?.shell ?? { type: UniqueItem.type, params: { id: parts.uid, label: parts.name, image: parts.image }, comps: [] }
    if (forms) forms.shell = null
    const item = restoreComponent({ uid: parts.uid, type: shell.type, params: shell.params, state: {}, comps: [...shell.comps, ...live.map((c) => c.toJSON())] })
    if (!(item instanceof Item)) throw new WorldError('It cannot take the shape of an item.')
    const who = holder ?? save.party?.[0] ?? null
    const ref = who ? findSheet(who, save.world) : null
    const game = ref ? getSheet(ref).game : null
    if (!ref || !game) throw new WorldError('There is no one to carry it.')
    const entity = GameEntity.fromRecord(game, catalog)
    const bag = entity.comp(Inventory)
    if (!bag || bag.put(item) <= 0) throw new WorldError(`${entity.name} has no room for it.`)
    return keepSheet(save, getSheet(ref).id, entity)
  }
})
