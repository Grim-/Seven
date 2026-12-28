import { allBeings, presenceOf } from '@shared/game/beings'
import { Forms, recordHealth } from '@shared/game/components'
import { GameEntity, type Catalog } from '@shared/game/core'
import type { GameSave } from '@shared/game/save'
import type { MapToken } from '../maps/TokenLayer'
import { heldVerbs } from './verbs'
import { bodyTargetActions } from './hud/targetActions/body'

/** The Beings standing in one space (map layer `layer`) of a map, as tokens. */
export function mapBeings(save: GameSave, map: string, layer: string, catalog: Catalog | null): MapToken[] {
  return allBeings(save).flatMap((being): MapToken[] => {
    const presence = presenceOf(being.presence)
    const deck = presence?.deckSpot?.()
    const spot = deck && save.interior && presence?.container() === save.interior.host
      ? { map: save.interior.map, ...deck }
      : presence?.spot?.()
    if (spot?.map !== map || spot.layer !== layer) return []
    const game = being.entity
    const entity = catalog ? GameEntity.fromRecord(game, catalog) : null
    const form = entity?.comp(Forms)?.top
    return [{
      at: spot.at, being: game.uid,
      visitor: {
        token: game.uid, sheet: game.uid, source: 'being', game,
        name: form?.title || game.name, image: form?.image || being.image || null,
        faction: being.faction, disposition: being.disposition, hp: recordHealth(game, catalog),
        line: catalog?.entity(game.template.kind, game.template.id)?.description ?? '', agent: null, dnd: null
      }
    }]
  })
}

export function beingActions(t: MapToken, catalog: Catalog | null) {
  const game = t.visitor.game
  if (!t.being || !game || !catalog) return []
  return bodyTargetActions(GameEntity.fromRecord(game, catalog).comps, t.visitor.name, game.uid)
}

export function beingTalk(token: MapToken, catalog: Catalog | null) {
  const { game, name } = token.visitor
  if (!token.being || !game || !catalog) return
  const entity = GameEntity.fromRecord(game, catalog)
  return heldVerbs(entity.comps, { name, body: game.uid }).find(({ verb }) => verb.id === 'talk')?.run
}
