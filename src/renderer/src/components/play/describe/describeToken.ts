import { resourcesOf } from '@shared/game/components'
import { GameEntity, type Catalog } from '@shared/game/core'
import type { MapToken } from '../../maps/TokenLayer'
import type { ThingCard } from './thingCard'

export function describeToken(token: MapToken, catalog: Catalog | null): ThingCard {
  const { visitor } = token
  const entity = visitor.game && catalog ? GameEntity.fromRecord(visitor.game, catalog) : null
  return {
    title: visitor.name,
    image: visitor.image,
    subtitle: visitor.line || undefined,
    rows: entity ? resourcesOf(entity).map((r) => ({ label: r.label, value: `${Math.round(r.current)} / ${Math.round(r.max)}` })) : [],
    verbs: []
  }
}
