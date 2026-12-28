import { noteFailure } from '../util/report'
import { GameEntity, isEntityVisible } from '@shared/game/core'
import { catalogFrom } from '@shared/game/defs'
import { placesIn, placesOnMap, type WorldMapUse, type PlaceVisitor } from '@shared/maps'
import { PLACE_TYPE_KEY } from '@shared/world'
import { npcActorId, npcToSheet } from '@shared/worldNpcs'
import { gameDefs } from '../../modules/game/store'
import { getSheet, sheetIds, sheetLine } from '../library/sheets'
import type { CharacterSheet } from '@shared/types'
import { visitOf } from '@shared/game/crossing/cameFrom'
import { standingIn, type GameSave } from '@shared/game/save'
import { agentAccess } from '../agents/access'
import { npcs } from './npcs'
import { worlds } from './store'
import { saveInPlay } from './playLayer'

function isRecordHidden(s: CharacterSheet): boolean {
  if (!s.game) return false
  try {
    const entity = GameEntity.fromRecord(s.game, catalogFrom(gameDefs.catalog()))
    return !isEntityVisible(entity)
  } catch (err) {
    noteFailure(err, 'worlds', 'Could not evaluate entity visibility')
    return false
  }
}

export function visitorOf(s: CharacterSheet, agents: { id: string; sheet?: string | null }[]): PlaceVisitor {
  return {
    sheet: s.id,
    name: s.title,
    image: s.image,
    line: sheetLine(s),
    dnd: s.dnd ? { hp: s.dnd.hp, ac: s.dnd.ac, stats: s.dnd.stats, conditions: s.dnd.conditions, speed: s.dnd.speed, hitDice: s.dnd.hitDice } : null,
    game: s.game ?? null,
    gameRules: s.gameRules ?? '',
    faction: s.faction ?? null,
    hidden: isRecordHidden(s),
    agent: agents.find((a) => a.sheet === s.id)?.id ?? null
  }
}

export function visitorsOf(ids: string[]): PlaceVisitor[] {
  const agents = agentAccess.list()
  return ids.flatMap((id) => {
    try {
      return [visitorOf(getSheet(id), agents)]
    } catch (err) {
      noteFailure(err, 'worlds', "Could not read a character's place")
      return []
    }
  })
}

/** The places an actor is at: from where the save (else `where`) says they are, kept to the map they stand on. */
export function placesOfActor(world: string, save: GameSave | null, uses: WorldMapUse[], places: Record<string, unknown>, actor: string, where: string): string[] {
  const map = standingIn(save, uses, actor)?.map
  const keys = placesIn(save?.characters[actor]?.where ?? where, world, places)
  if (!map) return keys
  const visit = visitOf(save, actor)
  if (visit?.map === map) return [visit.place]
  return placesOnMap(uses, map, keys)
}

export function whoIsHere(world: string, mapUses?: WorldMapUse[]): Record<string, PlaceVisitor[]> {
  if (!worlds.exists(world)) return {}
  const places = worlds.entities(world, PLACE_TYPE_KEY, false)
  const agents = agentAccess.list()
  const out: Record<string, PlaceVisitor[]> = {}
  const save = saveInPlay(world, false)
  const seen = new Set<string>()

  const uses = mapUses ?? worlds.outlineUses(world)
  const resolvedPlacesFor = (actorId: string, where: string): string[] => placesOfActor(world, save, uses, places, actorId, where)

  const pushSheet = (id: string, requireUnbound: boolean) => {
    if (seen.has(id)) return
    let s: CharacterSheet
    try {
      s = getSheet(id)
    } catch (err) {
      noteFailure(err, 'worlds', "Could not read a character's place")
      return
    }
    if (requireUnbound && s.save) return
    seen.add(id)
    for (const key of resolvedPlacesFor(id, s.story.where)) out[key] = [...(out[key] ?? []), visitorOf(s, agents)]
  }

  for (const id of Object.keys(save?.characters ?? {})) pushSheet(id, false)
  const rules = worlds.meta(world).rules
  for (const npc of npcs.list(world, 'play')) {
    if (npc.archetype) continue
    const actorId = npcActorId(world, npc.id)
    if (seen.has(actorId)) continue
    seen.add(actorId)
    const sheet = npcToSheet(npc, world, rules)
    for (const key of resolvedPlacesFor(actorId, sheet.story.where)) {
      out[key] = [...(out[key] ?? []), visitorOf(sheet, agents)]
    }
  }
  for (const { id } of sheetIds()) pushSheet(id, true)
  return out
}
