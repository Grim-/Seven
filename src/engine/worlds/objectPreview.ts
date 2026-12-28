import { Mind } from '@shared/game/components'
import { GameEntity, type PerformContext } from '@shared/game/core'
import type { ObjectPreview, ObjectPreviewRequest } from '@shared/game/objectPreview'
import { whatYouAre } from '@shared/game/whatYouAre'
import { rollDie } from '@shared/storyRolls'
import { effectCatalog } from '../effects/catalog'
import { getSheet } from '../library/sheets'
import { rollLoot } from './objects'
import { spawnedRecord } from './placedSpawn'
import { WorldError } from './store'

const PREVIEW_UID = 'preview'

/** A map object as a player would meet it, on a scratch copy that touches no world or save. */
export function previewObject(req: ObjectPreviewRequest): ObjectPreview {
  const cat = effectCatalog()
  if (!cat) throw new WorldError('The game module is not loaded, so the object cannot be tried.')
  const entity = GameEntity.fromRecord(
    req.record ??
      spawnedRecord(
        PREVIEW_UID,
        { name: req.name, comps: req.comps, owner: null, description: req.description, image: req.image },
        cat
      ),
    cat
  )
  if (!entity.description && req.description) entity.description = req.description
  if (!entity.image && req.image) entity.image = req.image
  const tried = req.verb ? tryVerb(entity, req.verb, req.actorSheet ?? null) : null
  return {
    record: entity.toRecord(),
    whatYouAre: entity.comp(Mind) ? whatYouAre(entity, { sort: 'a map object' }) : null,
    acts: entity.comps.flatMap((c) => c.acts()),
    tried
  }
}

function tryVerb(entity: GameEntity, verb: string, actorSheet: string | null): ObjectPreview['tried'] {
  const actor = actorSheet ? actorOf(actorSheet, entity) : new GameEntity(`${PREVIEW_UID}:actor`, { kind: 'character_template', id: '' }, 'Someone', entity.catalog)
  const flags: Record<string, boolean> = {}
  const ctx: PerformContext = { actor, args: {}, rollDie, rollLoot, setFlag: (key, value) => void (flags[key] = value) }
  const done = entity.perform(verb, ctx)
  return done ? { ...done, flags } : null
}

function actorOf(sheet: string, entity: GameEntity): GameEntity {
  const game = getSheet(sheet).game
  if (!game) throw new WorldError('That character has no game sheet, so it cannot try anything.')
  return GameEntity.fromRecord(game, entity.catalog)
}
