import type { Component } from '@shared/game/core'
import type { ObjectLayerData } from '@shared/maps'
import { componentDetails, type ThingCard } from './thingCard'

export function describeObject(object: ObjectLayerData, pieces: Component[]): ThingCard {
  return {
    title: object.name,
    image: object.image || null,
    ...componentDetails(pieces, object.name)
  }
}
