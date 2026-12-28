import type { GameEntity } from '../core'
import { conditionsHold } from './conditions'

/**
 * Whether `being` can cross ground of collision type `typeId` ('' is plain ground) as things stand now, else why not.
 * Asked once per patch, not per tile.
 */
export function canCross(being: GameEntity, typeId: string): true | string {
  if (!typeId) return true
  const type = being.catalog.collisionType(typeId)
  if (!type) return `No collision type "${typeId}"`
  if (type.passage === 'passable') return true
  if (type.passage === 'never') return `${type.label} can never be crossed`
  if (!type.crossWhen.length) return `Nothing lets ${being.name} cross ${type.label}`
  return conditionsHold(type.crossWhen, being, `${being.uid}:cross:${typeId}`) ? true : `${being.name} can't cross ${type.label}`
}
