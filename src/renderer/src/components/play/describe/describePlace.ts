import { createComponents } from '@shared/game/core'
import { zoneComponentsOf } from '@shared/game/zones'
import type { WorldEntity } from '@shared/world'
import { placeName } from '../../maps/placeShapes'
import { componentDetails, type ThingCard } from './thingCard'

const text = (value: unknown): string => (typeof value === 'string' ? value.trim() : '')

export function describePlace(places: Record<string, WorldEntity>, key: string): ThingCard {
  const place = places[key]
  const title = placeName(places, key)
  return {
    title,
    subtitle: text(place?.Now) || undefined,
    text: text(place?.Looks) || undefined,
    ...componentDetails(createComponents(zoneComponentsOf(place)), title)
  }
}
