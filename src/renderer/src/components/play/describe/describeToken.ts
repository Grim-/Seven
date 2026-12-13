import { Bond, Forms, resourcesOf } from '@shared/game/components'
import { GameEntity, type Catalog } from '@shared/game/core'
import type { MapToken } from '../../maps/TokenLayer'
import { componentDetails, type ThingCard } from './thingCard'

export function describeToken(token: MapToken, catalog: Catalog | null, player?: MapToken): ThingCard {
  const { visitor } = token
  const entity = visitor.game && catalog ? GameEntity.fromRecord(visitor.game, catalog) : null
  const viewer = player?.visitor.game && catalog ? GameEntity.fromRecord(player.visitor.game, catalog) : null
  const form = entity?.comp(Forms)?.top
  const visible = entity?.comps.filter(c => !(c instanceof Bond) || c.revealed(viewer)) ?? []
  const details = componentDetails(visible, form?.title || visitor.name)
  return {
    title: form?.title || visitor.name,
    image: form?.image || visitor.image,
    subtitle: visitor.line || undefined,
    rows: [...details.rows, ...(entity ? resourcesOf(entity).map((r) => ({ label: r.label, value: `${Math.round(r.current)} / ${Math.round(r.max)}` })) : [])],
    verbs: details.verbs
  }
}
