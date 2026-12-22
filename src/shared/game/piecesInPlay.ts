import { placedKey } from '../effects'
import { GameEntity, type Catalog, type Component } from './core'
import { mapStateKey } from './interior'
import type { GameSave } from './save'

/** A placed object's pieces as they are in play, from its record in the save (spawned when its map entered play). */
export function piecesInPlay(object: { id: string; name: string }, map: string, save: GameSave | null, catalog: Catalog | null): Component[] {
  if (!save) throw new Error(`${object.name} is not in play: there is no save.`)
  if (!catalog) throw new Error(`${object.name} cannot be shown: the game module is not loaded.`)
  const record = save.placed[placedKey({ map: mapStateKey(save, map), id: object.id })]
  if (!record) throw new Error(`${object.name} has not been spawned in this save.`)
  return GameEntity.fromRecord(record, catalog).comps
}
