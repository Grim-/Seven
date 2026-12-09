import { createComponents } from '@shared/game/core'
import type { ObjectLayerData } from '@shared/maps'
import { componentDetails, type ThingCard } from './thingCard'

export function describeObject(object: ObjectLayerData): ThingCard {
  return {
    title: object.name,
    image: object.image || null,
    ...componentDetails(createComponents(object.comps), object.name)
  }
}
