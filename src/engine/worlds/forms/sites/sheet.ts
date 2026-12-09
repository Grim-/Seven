import { Equipment, Forms, Inventory, Item } from '@shared/game/components'
import { GameEntity, type Catalog, type Component } from '@shared/game/core'
import type { GameSave } from '@shared/game/save'
import { findSheet, getSheet, setGame } from '../../../library/sheets'
import { WorldError } from '../../store'
import { registerBodySite, standingOf, type BodyParts, type FoundBody } from '../body'

function heldItems(entity: GameEntity): Item[] {
  const worn = entity.comp(Equipment)?.comps.filter((c): c is Item => c instanceof Item) ?? []
  return [...(entity.comp(Inventory)?.items ?? []), ...worn]
}

function fitsEntity(comp: Component, catalog: Catalog): boolean {
  return comp.canApply(new GameEntity('probe', { kind: 'probe', id: 'probe' }, 'probe', catalog)) === true
}

function heldBody(sheet: string, entity: GameEntity, item: Item, forms: Forms, catalog: Catalog, save: GameSave): FoundBody {
  return {
    forms,
    holder: sheet,
    standing: () => standingOf(save, sheet),
    parts: (): BodyParts => {
      const stays = item.comps.filter((c) => !fitsEntity(c, catalog))
      forms.shell = { type: item.type, params: { ...item.params }, comps: stays.map((c) => c.toJSON()) }
      return {
        uid: item.uid,
        name: forms.top?.title ?? String(item.params.label || item.id),
        image: forms.top?.image || String(item.params.image || ''),
        comps: item.comps.filter((c) => !stays.includes(c)).map((c) => c.toJSON())
      }
    },
    keep: (next) => {
      setGame(sheet, entity.toRecord())
      return next
    },
    detach: (next) => {
      item.parent?.remove(item)
      setGame(sheet, entity.toRecord())
      return next
    }
  }
}

function ownBody(sheet: string, entity: GameEntity, forms: Forms, save: GameSave): FoundBody {
  return {
    forms,
    holder: null,
    standing: () => standingOf(save, sheet),
    parts: () => ({ uid: entity.uid, name: entity.name, image: forms.top?.image ?? '', comps: entity.comps.map((c) => c.toJSON()) }),
    keep: (next) => {
      setGame(sheet, entity.toRecord())
      return next
    },
    detach: () => {
      throw new WorldError('A party member cannot leave its character sheet yet.')
    }
  }
}

registerBodySite({
  find(save, uid, catalog) {
    const ids = [...new Set([...(save.party ?? []), ...Object.keys(save.characters)])]
    for (const id of ids) {
      const ref = findSheet(id, save.world)
      const game = ref ? getSheet(ref).game : null
      if (!ref || !game) continue
      const sheet = getSheet(ref).id
      const entity = GameEntity.fromRecord(game, catalog)
      const own = entity.uid === uid ? entity.comp(Forms) : null
      if (own) return ownBody(sheet, entity, own, save)
      const item = heldItems(entity).find((i) => i.uid === uid)
      const forms = item?.comp(Forms)
      if (item && forms) return heldBody(sheet, entity, item, forms, catalog, save)
    }
    return null
  }
})
