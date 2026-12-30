import { mapStateKey, spawnGroup } from '@shared/game/interior'
import { Body } from '@shared/game/components'
import { interactionDefs } from '@shared/game/components/InteractionPoint'
import { createComponents, GameEntity } from '@shared/game/core'
import { partyMembers, type GameSave } from '@shared/game/save'
import { layerOn, mapThingKey, SPAWNER_THING, type CreatureSpawner, type MapData, type WorldMapUse } from '@shared/maps'
import { mapSpaces } from '@shared/mapLayers/completeMap'
import type { Point } from '@shared/shapes'
import { npcActorId, splitNpcRef } from '@shared/worldNpcs'
import { findSheet, getSheet } from '../library/sheets'
import { report } from '../util/report'
import { effectCatalog } from '../effects/catalog'
import { npcs } from './npcs'
import { isSpawnedNpcStanding, resolveSpawnerTemplate, stampIntoSaveState, type ResolvedSpawnerTemplate } from './npcStamp'
import { saveInPlay } from './playLayer'
import { saves } from './saves'
import { worlds } from './store'
import { spawnPlaced } from './placedSpawn'
import { resetDue, spawnDue } from './spawnRules'
import './spawnRules/index'

interface Spawned {
  creature: string
  at: number
}

function spawnedBy(save: GameSave, map: string, spawner: string): Spawned | null {
  const held = save.records[spawnGroup(save, map)]?.[spawner]
  return held && typeof held.creature === 'string' && typeof held.at === 'number' ? { creature: held.creature, at: held.at } : null
}

function partyHasLivingMember(save: GameSave): boolean {
  const cat = effectCatalog()
  if (!cat) return true
  const partyIds = partyMembers(save)
  if (!partyIds.length) return true
  let sawGameRecord = false
  for (const id of partyIds) {
    const rec = save.characters[id]?.game ?? (findSheet(id, save.world) ? getSheet(findSheet(id, save.world)!).game : null)
    if (!rec) continue
    sawGameRecord = true
    const health = GameEntity.fromRecord(rec, cat).comp(Body)
    if (!health || (!health.isDead && health.get() > 0)) return true
  }
  return !sawGameRecord
}

function inCombatGrace(save: GameSave): boolean {
  const grace = save.combatGrace
  if (!grace) return false
  return save.clock.time < grace.until
}

/** Where the party stands in one map layer of a map. */
function partyOn(save: GameSave, map: string, layer: string): Point[] {
  if (!partyHasLivingMember(save) || inCombatGrace(save)) return []
  const stand = save.stand[map] ?? {}
  const partyIds = partyMembers(save)
  return partyIds.flatMap((id) => (stand[id]?.layer === layer ? [stand[id].at] : []))
}

function clear(save: GameSave, actorOrUid: string): GameSave {
  const npcId = splitNpcRef(actorOrUid)?.id ?? actorOrUid
  const actorId = npcActorId(save.world, npcId)
  const { [npcId]: _gone, ...restNpcs } = save.npcs
  return {
    ...save,
    npcs: restNpcs,
    stand: Object.fromEntries(
      Object.entries(save.stand).map(([map, list]) => [
        map,
        Object.fromEntries(Object.entries(list).filter(([token]) => token !== actorId && token !== actorOrUid))
      ])
    )
  }
}

function place(save: GameSave, map: string, layer: string, spawner: CreatureSpawner, target: ResolvedSpawnerTemplate, use: WorldMapUse | null): GameSave {
  const stamped = stampIntoSaveState(save, use ? [use] : [], {
    target,
    customName: spawner.name,
    faction: spawner.faction ?? undefined,
    disposition: spawner.disposition,
    lootTableId: spawner.lootTableId ?? null,
    map,
    at: { layer, at: spawner.at },
    isSpawnerCreature: true
  })
  const game = stamped.save.npcs[stamped.npcId]?.game
  if (game && spawner.interactionPoints?.length) {
    const points = createComponents(interactionDefs(spawner.interactionPoints))
    game.comps = [...game.comps, ...points.map(c => c.toJSON())]
  }
  return {
    ...stamped.save,
    records: {
      ...stamped.save.records,
      [spawnGroup(save, map)]: { ...(stamped.save.records[spawnGroup(save, map)] ?? {}), [spawner.id]: { creature: stamped.actorId, at: save.clock.time } }
    }
  }
}

function wake(save: GameSave, map: string, layer: string, spawner: CreatureSpawner, entering: boolean, use: WorldMapUse | null): GameSave {
  const target = resolveSpawnerTemplate(spawner.monsterId, save.world)
  if (!target) {
    report('warning', 'worlds', `Spawner ${spawner.name} on map ${map}: no archetype or bestiary has "${spawner.monsterId}".`)
    return save
  }
  const held = spawnedBy(save, map, spawner.id)
  const check = { spawner, save, party: partyOn(save, map, layer), entering, spawnedAt: held?.at ?? null }
  if (!held) return spawnDue(check) ? place(save, map, layer, spawner, target, use) : save
  if (isSpawnedNpcStanding(save, spawner.monsterId, held.creature, effectCatalog()) || !resetDue(check)) return save
  return place(clear(save, held.creature), map, layer, spawner, target, use)
}

function rest(save: GameSave, map: string, spawner: CreatureSpawner): GameSave {
  const held = spawnedBy(save, map, spawner.id)
  if (!held || save.battle) return save
  const { [spawner.id]: _gone, ...kept } = save.records[spawnGroup(save, map)] ?? {}
  return { ...clear(save, held.creature), records: { ...save.records, [spawnGroup(save, map)]: kept } }
}

export function wakeSpawners(save: GameSave, map: MapData, entering: boolean, use: WorldMapUse | null = null): GameSave {
  const on = (s: CreatureSpawner) => !save.spawnerStates?.[mapStateKey(save, map.id)]?.[s.id]?.disabled && (!use || layerOn(use, mapThingKey(SPAWNER_THING, s.id), save.flags))
  return mapSpaces(map).reduce(
    (after, space) => (space.spawners ?? []).reduce((next, spawner) => (on(spawner) ? wake(next, map.id, space.id, spawner, entering, use) : rest(next, map.id, spawner)), after),
    save
  )
}

export function wakeMapSpawners(world: string, mapId: string, entering: boolean): GameSave | null {
  const use = worlds.outlineUse(world, mapId)
  const map = use?.instance
  const save = saveInPlay(world, true)
  if (!map || !save) return save
  const next = spawnPlaced(wakeSpawners(save, map, entering, use))
  if (next === save) return save
  const written = saves.write(next)
  npcs.emit('changed', world)
  return written
}
