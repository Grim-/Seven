import { GameEntity, verbLabel, type Component } from '@shared/game/core'
import type { ObjectLayerData } from '@shared/maps'
import { offeredVerbs } from '../verbs'
import type { ThingCard } from './thingCard'

export function describeObject(object: ObjectLayerData, source: GameEntity | Component[]): ThingCard {
  const pieces = source instanceof GameEntity ? source.comps : source
  const description = (source instanceof GameEntity ? source.description : '') || object.description || ''
  return {
    title: object.name,
    image: object.image || null,
    ...(description.trim() ? { text: description.trim() } : {}),
    rows: pieces.flatMap((c) => c.tooltipRows()),
    verbs: offeredVerbs(source, object.name).map((v) => v.label || verbLabel(v.verb, object.name))
  }
}
