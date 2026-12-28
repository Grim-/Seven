import { placedKey } from '../effects'
import { GameEntity, type Catalog, type Component } from './core'
import { mapStateKey } from './interior'
import type { GameSave } from './save'

/** A placed object as its live `GameEntity` in play, from its record in the save (spawned when its map entered play). */
export function entityInPlay(object: { id: string; name: string; description?: string; image?: string }, map: string, save: GameSave | null, catalog: Catalog | null): GameEntity {
  if (!save) throw new Error(`${object.name} is not in play: there is no save.`)
  if (!catalog) throw new Error(`${object.name} cannot be shown: the game module is not loaded.`)
  const record = save.placed[placedKey({ map: mapStateKey(save, map), id: object.id })]
  if (!record) throw new Error(`${object.name} has not been spawned in this save.`)
  const entity = GameEntity.fromRecord(record, catalog)
  if (!entity.description && object.description) entity.description = object.description
  if (!entity.image && object.image) entity.image = object.image
  return entity
}

/** A placed object's pieces as they are in play, from its record in the save (spawned when its map entered play). */
export function piecesInPlay(object: { id: string; name: string; description?: string; image?: string }, map: string, save: GameSave | null, catalog: Catalog | null): Component[] {
  return entityInPlay(object, map, save, catalog).comps
}
