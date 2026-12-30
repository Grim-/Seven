import { placedKey } from '@shared/effects'
import { createComponent, GameEntity, type Catalog, type EntityRecord } from '@shared/game/core'
import { mapStateKey } from '@shared/game/interior'
import type { GameSave } from '@shared/game/save'
import type { MapData } from '@shared/maps'
import { effectCatalog } from '../effects/catalog'
import { placedThings, thingsPlacedOn, type PlacedThing } from '../effects/placed'
import { noteFailure } from '../util/report'
import { saves } from './saves'
import { worlds } from './store'

/** A placed thing's first moment in play: built from what the map gives it, its pieces' `onSpawned` run once, then its first record. */
export function spawnedRecord(uid: string, thing: Pick<PlacedThing, 'name' | 'comps' | 'owner' | 'description' | 'image'>, cat: Catalog): EntityRecord {
  const entity = new GameEntity(uid, { kind: 'character_template', id: '' }, thing.name, cat)
  for (const def of thing.comps) {
    const made = createComponent(def)
    if (made) entity.add(made)
  }
  entity.owner = thing.owner
  entity.description = thing.description ?? ''
  entity.image = thing.image ?? ''
  entity.start()
  try {
    entity.spawned()
    return entity.toRecord()
  } finally {
    entity.stop()
  }
}

/** Which map copies each save last spawned, and at which version of the world's maps, so a write only looks again when something moved or a map changed. */
const spawnedAt = new Map<string, number>()

/**
 * Every placed thing on a map someone stands on lives in the save from the moment that map enters play: each one not
 * yet in the save is spawned now, once ever. A map re-pulled with new things spawns just those; existing ones keep their state.
 */
export function spawnPlaced(save: GameSave): GameSave {
  const cat = effectCatalog()
  if (!cat || !worlds.exists(save.world)) return save
  const version = worlds.mapUsesVersion(save.world)
  let placed = save.placed
  for (const [map, standing] of Object.entries(save.stand)) {
    if (!Object.keys(standing).length) continue
    const state = mapStateKey(save, map)
    const seen = `${save.id}|${state}`
    if (spawnedAt.get(seen) === version) continue
    for (const thing of placedThings(save.world, map)) {
      const key = placedKey({ map: state, id: thing.id })
      if (placed[key]) continue
      placed = { ...placed, [key]: spawnedRecord(placedKey({ map, id: thing.id }), thing, cat) }
    }
    spawnedAt.set(seen, version)
  }
  return placed === save.placed ? save : { ...save, placed }
}

/** `save` with everything on the maps someone stands on spawned, written when any of it was new. */
export function spawnedNow(save: GameSave): GameSave {
  const next = spawnPlaced(save)
  return next === save ? save : saves.write(next)
}

saves.shapeWith(spawnPlaced)

// Something new on a map already in play joins the saves standing on it at once, not when they next happen to be written.
worlds.on('mapSaved', (world: string, instance: MapData) => {
  const things = thingsPlacedOn(instance)
  for (const save of saves.all()) {
    if (save.world !== world || !Object.keys(save.stand[instance.id] ?? {}).length) continue
    const map = mapStateKey(save, instance.id)
    // What was looked at so far may have been the map before this change.
    spawnedAt.delete(`${save.id}|${map}`)
    if (saves.isEarlier(save.id) || things.every((t) => save.placed[placedKey({ map, id: t.id })])) continue
    try {
      spawnedNow(save)
    } catch (err) {
      noteFailure(err, 'worlds', `Could not put what is new on "${instance.name}" into the save "${save.name}"`)
    }
  }
})
