import { Forms, heldItems, type Item } from '@shared/game/components'
import { GameEntity, type Catalog, type Component } from '@shared/game/core'
import type { GameSave } from '@shared/game/save'
import { offMaps, standOn } from '@shared/maps'
import { findSheet, getSheet, setGame } from '../../../library/sheets'
import { WorldError } from '../../store'
import { registerBodySite, standingOf, type BodyParts, type FoundBody } from '../body'

function fitsEntity(comp: Component, catalog: Catalog): boolean {
  return comp.canApply(new GameEntity('probe', { kind: 'probe', id: 'probe' }, 'probe', catalog)) === true
}

export function keepSheet(save: GameSave, sheet: string, entity: GameEntity): GameSave {
  const character = save.characters[sheet]
  if (character) return { ...save, characters: { ...save.characters, [sheet]: { ...character, game: entity.toRecord() } } }
  setGame(sheet, entity.toRecord())
  return save
}

function heldBody(sheet: string, entity: GameEntity, item: Item, catalog: Catalog, save: GameSave): FoundBody {
  return {
    body: item,
    holder: sheet,
    standing: () => standingOf(save, sheet),
    parts: (): BodyParts => {
      const forms = item.comp(Forms)
      const stays = item.comps.filter((c) => !fitsEntity(c, catalog))
      if (forms) forms.shell = { type: item.type, params: { ...item.params }, comps: stays.map((c) => c.toJSON()) }
      return {
        uid: item.uid,
        name: forms?.top?.title ?? String(item.params.label || item.id),
        image: forms?.top?.image || String(item.params.image || ''),
        comps: item.comps.filter((c) => !stays.includes(c)).map((c) => c.toJSON())
      }
    },
    keep: (next) => {
      return keepSheet(next, sheet, entity)
    },
    detach: (next) => {
      item.parent?.remove(item)
      return keepSheet(next, sheet, entity)
    },
    home: () => null,
    actor: () => null
  }
}

function ownBody(sheet: string, entity: GameEntity, save: GameSave): FoundBody {
  return {
    body: entity,
    holder: null,
    standing: () => standingOf(save, sheet),
    parts: () => ({ uid: entity.uid, name: entity.name, image: entity.comp(Forms)?.top?.image ?? '', comps: entity.comps.map((c) => c.toJSON()) }),
    keep: (next) => {
      return keepSheet(next, sheet, entity)
    },
    detach: next => {
      if (next.party?.includes(sheet)) throw new WorldError('A party member cannot leave its character sheet.')
      const { [sheet]: _removed, ...characters } = next.characters
      return { ...next, characters, stand: offMaps(next.stand, sheet) }
    },
    home: () => save.characters[sheet] && !save.party?.includes(sheet)
      ? { site: 'sheet', key: sheet, state: { where: save.characters[sheet].where } }
      : null,
    actor: () => sheet
  }
}

registerBodySite({
  id: 'sheet',
  restore(save, sealed, home, spot) {
    return {
      ...save,
      characters: { ...save.characters, [home.key]: { game: sealed.record, where: String(home.state.where ?? '') } },
      stand: standOn(save.stand, home.key, spot.map, spot.at)
    }
  },
  find(save, uid, catalog) {
    const ids = [...new Set([...(save.party ?? []), ...Object.keys(save.characters)])]
    for (const id of ids) {
      const ref = findSheet(id, save.world)
      const game = ref ? getSheet(ref).game : null
      if (!ref || !game) continue
      const sheet = getSheet(ref).id
      const entity = GameEntity.fromRecord(game, catalog)
      if (entity.uid === uid) return ownBody(sheet, entity, save)
      const item = heldItems(entity).find((i) => i.uid === uid)
      if (item) return heldBody(sheet, entity, item, catalog, save)
    }
    return null
  }
})
