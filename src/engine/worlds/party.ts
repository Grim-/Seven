import { placeBeingFromObject } from './placeBeing'
import { noteFailure } from '../util/report'
import { isBeingMapObject, layerOn, mapObjects, mapThingKey, objectSpot, offMaps, PLACE_THING, placesIn, placeSpot, standOn, type MapSpot, type Standing } from '@shared/maps'
import { arrivalSpot } from './arrivals'
import { mapSpawnSpot } from '@shared/mapLayers/completeMap'
import { PLACE_TYPE_KEY, worldLink } from '@shared/world'
import { npcActorId, splitNpcRef } from '@shared/worldNpcs'
import { OnLeaveWorld } from '@shared/game/signals/movement/OnLeaveWorld'
import type { GameSave, SaveCreateOptions, SaveLoadoutOverride } from '@shared/game/save'
import { GameEntity, createComponent } from '@shared/game/core'
import { Abilities, Ability, Buffs, Progression, Body, Inventory, ensureCharacterDefaults } from '@shared/game/components'
import { ABILITY_TEMPLATES, BUFF_TEMPLATES, ITEM_TEMPLATES, catalogFrom } from '@shared/game/defs'
import { renderSentenceTemplate } from '@shared/game/effectWords'
import { findSheet, getSheet, setGame, setSheetSave, sheetIds, storedGame } from '../library/sheets'
import { defaultCharacterGameRecord } from './defaultGame'
import { snapshotAlmanacsForSave } from '../almanac/snapshot'
import { almanacs } from '../almanac/store'
import { gameDefs } from '../../modules/game/store'
import { npcs } from './npcs'
import { startRun } from '../storyboards/runner'
import { saves } from './saves'
import { WorldError, worlds } from './store'
import { storyboards } from './storyboards'
import { wakeMapSpawners } from './spawners'
import { assertOutOfCombat } from './battleGate'
import { letGo, sayLeaving } from './leaving'
import { left } from './leaving/bus'

left.on(OnLeaveWorld.id, (news) => {
  const { [news.payload.who]: _gone, ...characters } = news.save.characters
  news.save = { ...news.save, characters, ...(news.save.party ? { party: news.save.party.filter((p) => p !== news.payload.who) } : {}) }
})

export function takeOut(sheet: string): GameSave | null {
  const npc = splitNpcRef(sheet)
  if (npc) {
    const actorId = npcActorId(npc.world, npc.id)
    const save = saves.current(npc.world)
    if (!save) return null
    if (!npcs.hasTemplate(npc.world, npc.id)) return npcs.removeInSave(npc.world, npc.id)
    const cur = npcs.find(npc.id, npc.world, 'play')
    if (cur) npcs.updateInSave(npc.world, npc.id, { story: { ...cur.story, where: '' } })
    const latest = saves.get(save.id)
    return saves.write({
      ...latest,
      ...(latest.party ? { party: latest.party.filter((p) => p !== actorId) } : {}),
      stand: offMaps(latest.stand, actorId)
    })
  }
  // The sheet may have been deleted while it was still listed in a save; the save still has to let go of it.
  const sheetId = findSheet(sheet)
  if (!sheetId) {
    for (const save of saves.all().filter((v) => sheet in v.characters)) letGo(save.id, sheet)
    return null
  }
  const s = getSheet(sheetId)
  const save = s.save ? saves.read(s.save) : null
  if (!save) {
    if (s.save) setSheetSave(s.id, '')
    return null
  }
  sayLeaving(save.id, s.id)
  // What they answered with may have changed them, or already taken them out.
  if (!followsSave(s.id, save.id)) return saves.read(save.id)
  const held = saves.get(save.id).characters[s.id]
  const next = letGo(save.id, s.id)
  setSheetSave(s.id, '', { game: held?.game ?? null, gameRules: worlds.exists(save.world) ? worlds.meta(save.world).rules : '' })
  return next
}

export function bring(id: string, sheet: string, where = ''): GameSave {
  const save = saves.get(id)
  const npc = splitNpcRef(sheet)
  if (npc) {
    const cur = npcs.find(npc.id, npc.world, 'play')
    if (!cur) return save
    const prev = save.npcs[npc.id]
    const prevObj = prev && typeof prev === 'object' ? prev : {}
    return saves.change(id, (v) => ({
      ...v,
      npcs: {
        ...v.npcs,
        [npc.id]: {
          ...prevObj,
          story: { ...cur.story, where: where || cur.story.where }
        }
      }
    }))
  }
  const s = getSheet(sheet)
  if (s.save === id) return save
  if (s.save) takeOut(s.id)
  const carried = storedGame(s.id)
  const next = saves.change(id, (v) => ({ ...v, characters: { ...v.characters, [s.id]: { game: carried.game, where } } }))
  setSheetSave(s.id, id)
  return next
}

/** Whether this is a character, by its own id, whose page reads and writes its state in this save. */
const followsSave = (sheet: string, save: string): boolean => !splitNpcRef(sheet) && findSheet(sheet) === sheet && getSheet(sheet).save === save

export function removeSave(id: string): boolean {
  const save = saves.read(id)
  if (!save) return false
  snapshotAlmanacsForSave(id)
  for (const sheet of Object.keys(save.characters)) {
    // Only someone whose page follows this save takes their state home. Anyone else listed here is in another save, or gone: they stay as they are there.
    if (followsSave(sheet, id)) takeOut(sheet)
    else letGo(id, sheet)
  }
  return saves.remove(id)
}

export function removeWorldSaves(world: string): number {
  const list = saves.list(world)
  for (const s of list) removeSave(s.id)
  return list.length
}

function loadOrInitCharacterEntity(
  sheetId: string,
  heldGame: GameSave['characters'][string]['game'],
  catalog: ReturnType<typeof catalogFrom>,
  ensureAlive = false
): GameEntity {
  const baseRecord = heldGame ?? new GameEntity(sheetId, { kind: 'character', id: sheetId }, sheetId, catalog).toRecord()
  const entity = GameEntity.fromRecord(baseRecord, catalog)
  ensureCharacterDefaults(entity)
  if (ensureAlive) {
    const hp = entity.comp(Body)
    if (hp && (hp.isDead || hp.get() <= 0)) hp.revive(1)
  }
  return entity
}

function applyLoadoutOverride(saveId: string, sheetId: string, override: SaveLoadoutOverride): void {
  const save = saves.read(saveId)
  const held = save?.characters[sheetId]
  if (!save || !held) return
  const catalog = catalogFrom(gameDefs.catalog())
  const entity = loadOrInitCharacterEntity(sheetId, held.game, catalog)

  if (override.classId) {
    entity.ensure(Progression).grantClass(override.classId, { bypassConditions: true, reason: 'quick_start' })
  }

  if (override.abilities?.length) {
    let abilities = entity.comp(Abilities)
    if (!abilities) {
      abilities = createComponent({ type: 'abilities' }) as Abilities
      entity.add(abilities)
    }
    for (const abilityId of override.abilities) {
      if (abilities.find(abilityId)) continue
      const tpl = catalog.template(ABILITY_TEMPLATES, abilityId)
      const def = tpl ? { ...(tpl as Record<string, unknown>), type: 'ability', id: abilityId } : { type: 'ability', id: abilityId }
      const made = createComponent(def as Parameters<typeof createComponent>[0])
      if (made instanceof Ability) abilities.add(made)
    }
  }

  if (override.items?.length) {
    let inventory = entity.comp(Inventory)
    if (!inventory) {
      inventory = createComponent({ type: 'inventory' }) as Inventory
      entity.add(inventory)
    }
    for (const itemId of override.items) {
      const tpl = catalog.template(ITEM_TEMPLATES, itemId)
      const def = tpl ? { ...(tpl as Record<string, unknown>), type: 'item', id: itemId } : { type: 'item', id: itemId }
      inventory.give(def as Parameters<typeof inventory.give>[0], 1)
    }
  }

  if (override.buffs?.length) {
    let buffs = entity.comp(Buffs)
    if (!buffs) {
      buffs = createComponent({ type: 'buffs' }) as Buffs
      entity.add(buffs)
    }
    for (const buffId of override.buffs) {
      const tpl = catalog.template(BUFF_TEMPLATES, buffId)
      const def = tpl ? { ...(tpl as Record<string, unknown>), type: 'buff', id: buffId } : { type: 'buff', id: buffId }
      buffs.apply(def as Parameters<typeof buffs.apply>[0], entity, `start:${buffId}`)
    }
  }

  saves.change(saveId, (s) => ({
    ...s,
    characters: { ...s.characters, [sheetId]: { ...s.characters[sheetId], game: entity.toRecord() } }
  }))
}

export function createNewWorldSave(world: string, name: string, options?: SaveCreateOptions): GameSave {
  if (!worlds.exists(world)) return saves.create(world, name, false)
  const uses = worlds.outlineUses(world)
  const save = saves.create(world, name, false, blank => {
    let next = blank
    for (const use of uses) {
      const map = use.instance
      if (!map) continue
      for (const obj of mapObjects(map.layers)) {
        if (!obj.visible || !isBeingMapObject(obj)) continue
        next = placeBeingFromObject(next, use.map, obj, objectSpot(map, obj))
      }
    }
    return next
  })

  const resolveSheetId = (ref: string | null | undefined): string | null => {
    if (!ref) return null
    try {
      return getSheet(ref).id
    } catch {
      return null
    }
  }

  const w = worlds.meta(world)
  const launch = w.launch
  const player = resolveSheetId(options?.player !== undefined ? options.player : w.player)
  const companions = (options?.companions ?? []).map(resolveSheetId).filter((c): c is string => Boolean(c) && c !== player)
  const startingPlace = options?.startingPlace !== undefined ? options.startingPlace : (launch?.startingPlace ?? null)
  const startingTime = options?.startingTime ?? launch?.startingTime ?? 8 * 3600
  const whereStr = startingPlace ? worldLink(world, PLACE_TYPE_KEY, startingPlace) : ''

  const rawStood = worlds.oldStand(world)
  const stood: typeof rawStood = {}
  for (const [mapId, standMap] of Object.entries(rawStood)) {
    const valid = Object.fromEntries(Object.entries(standMap).filter(([k]) => resolveSheetId(k) !== null))
    if (Object.keys(valid).length) stood[mapId] = valid
  }
  const startingMap =
    options?.startingMap !== undefined
      ? options.startingMap
      : (launch?.startingMap ?? (startingPlace ? uses.find((u) => Boolean(u.entrances?.[startingPlace]))?.map : null) ?? Object.keys(stood)[0] ?? worlds.mainMap(world))

  const standingSheets = new Set<string>()
  for (const standMap of Object.values(stood)) {
    for (const sheetId of Object.keys(standMap)) {
      standingSheets.add(sheetId)
    }
  }
  const worldPlaces = worlds.entities(world, PLACE_TYPE_KEY, false, 'template')
  const npcHomeWhere = new Map<string, string>()
  for (const { id } of sheetIds()) {
    try {
      const s = getSheet(id)
      if (!s.save && s.story.where && placesIn(s.story.where, world, worldPlaces).length) {
        standingSheets.add(id)
        npcHomeWhere.set(id, s.story.where)
      }
    } catch {
      // Ignore unreadable sheet
    }
  }
  const worldTemplateNpcs = npcs.list(world, 'template').filter((n) => !n.archetype)
  for (const wNpc of worldTemplateNpcs) {
    const actorId = npcActorId(world, wNpc.id)
    standingSheets.delete(actorId)
    if (wNpc.story.where && placesIn(wNpc.story.where, world, worldPlaces).length) {
      npcHomeWhere.set(actorId, wNpc.story.where)
    }
  }
  if (player) standingSheets.add(player)
  for (const c of companions) standingSheets.add(c)

  /** Where arrivals stand on each map, worked out once. */
  const arrivals = new Map<string, MapSpot>()
  const spawnPointFor = (mapId: string, placeKey: string | null, indexOffset: number): Standing => {
    const beside = (spot: MapSpot): Standing => ({ layer: spot.layer, at: { x: Math.round(spot.at.x) + indexOffset * 28, y: Math.round(spot.at.y) } })
    if (options?.startingAt) return beside(options.startingAt)
    const spot = placeSpot(uses.find((u) => u.map === mapId), placeKey ?? '')
    if (spot) return beside(spot)
    const m = uses.find(u => u.map === mapId)?.instance
    if (!m) throw new WorldError(`${mapId} is not one of this world's maps.`)
    const known = arrivals.get(mapId)
    if (known) return beside(known)
    if (!mapSpawnSpot(m)) noteFailure(new Error(`${m.name} has no spawn point, so arrivals stand on the open ground nearest the middle of its first map layer. Add one in Map Studio.`), 'Worlds', 'Arriving on a map')
    const arrival = arrivalSpot(world, mapId, null)
    arrivals.set(mapId, arrival)
    return beside(arrival)
  }

  const partyList = [player, ...companions].filter((id): id is string => Boolean(id))
  if (startingMap && partyList.length) {
    partyList.forEach((sheetId, idx) => {
      const alreadyPlaced = Object.values(stood).some((m) => Boolean(m[sheetId]))
      if (!alreadyPlaced || startingPlace || options?.startingAt) {
        stood[startingMap] = {
          ...(stood[startingMap] ?? {}),
          [sheetId]: spawnPointFor(startingMap, startingPlace, idx)
        }
      }
    })
  }

  // Also place NPCs whose story.where matches a shaped place onto that map
  for (const [npcId, npcWhere] of npcHomeWhere.entries()) {
    if (partyList.includes(npcId)) continue
    const alreadyPlaced = Object.values(stood).some((m) => Boolean(m[npcId]))
    if (alreadyPlaced) continue
    const placeKey = placesIn(npcWhere, world, worldPlaces)[0]
    if (!placeKey) continue
    const mapUse = uses.find((u) => Boolean(u.entrances?.[placeKey])) ?? (startingMap ? uses.find((u) => u.map === startingMap) : uses[0])
    if (!mapUse) continue
    stood[mapUse.map] = {
      ...(stood[mapUse.map] ?? {}),
      [npcId]: spawnPointFor(mapUse.map, placeKey, 0)
    }
  }

  const catalog = catalogFrom(gameDefs.catalog())
  for (const sheetId of standingSheets) {
    try {
      const isParty = partyList.includes(sheetId)
      const brought = bring(save.id, sheetId, isParty ? whereStr : (npcHomeWhere.get(sheetId) ?? ''))
      // Initialize defaults and ensure party members (and any NPC with an existing game record) start alive with full HP
      const held = brought.characters[sheetId]
      if (held && (isParty || held.game)) {
        const entity = loadOrInitCharacterEntity(sheetId, held.game, catalog, true)
        saves.change(save.id, (s) => ({
          ...s,
          characters: { ...s.characters, [sheetId]: { ...s.characters[sheetId], game: entity.toRecord() } }
        }))
      }
      if (isParty && options?.loadout?.[sheetId]) {
        applyLoadoutOverride(save.id, sheetId, options.loadout[sheetId])
      }
    } catch (err) {
      noteFailure(err, 'worlds', 'Could not bring a character into the save')
    }
  }

  for (const wNpc of worldTemplateNpcs) {
    const actorId = npcActorId(world, wNpc.id)
    const isParty = partyList.includes(actorId)
    if (!isParty && !wNpc.game) continue
    try {
      const entity = loadOrInitCharacterEntity(actorId, wNpc.game, catalog, true)
      saves.change(save.id, (s) => ({
        ...s,
        npcs: {
          ...s.npcs,
          [wNpc.id]: {
            ...(s.npcs[wNpc.id] ?? {}),
            game: entity.toRecord(),
            story: { ...wNpc.story, where: isParty ? whereStr : wNpc.story.where }
          }
        }
      }))
    } catch (err) {
      noteFailure(err, 'worlds', 'Could not initialize a world NPC in the save')
    }
  }


  const sheetDisplayName = (id: string | null): string => {
    if (!id) return ''
    try {
      return getSheet(id).title || id
    } catch {
      return id
    }
  }
  const playerName = sheetDisplayName(player)
  const companionNames = companions.map((c) => sheetDisplayName(c)).filter(Boolean)
  const partyNames = [playerName, ...companionNames].filter(Boolean).join(' and ')
  const placeName = startingPlace ? String(worldPlaces[startingPlace]?.Name || startingPlace) : ''
  const openingVars: Record<string, string> = {
    player: playerName,
    party: partyNames,
    companions: companionNames.join(' and '),
    place: placeName,
    world: w.name
  }

  // Create dedicated 1-to-1 Almanac for this save, seeded from World opening + start options
  let almanacId = ''
  try {
    const alm = almanacs.save({
      id: `${save.id}_${w.id}`,
      title: `${w.name} — ${save.name}`,
      worldId: world,
      saveId: save.id,
      clockId: save.clockId || 'standard',
      currentTime: startingTime,
      cast: partyList,
      threads: [],
      entries: [],
      opening: {
        premise: renderSentenceTemplate(options?.premise ?? launch?.premise ?? '', openingVars),
        incitingIncident: renderSentenceTemplate(options?.incitingIncident ?? launch?.incitingIncident ?? '', openingVars),
        startingWhere: whereStr,
        startingTime,
        tone: options?.tone ?? launch?.tone ?? '',
        setting: launch?.setting ?? '',
        timePeriod: launch?.timePeriod ?? '',
        startingMap: startingMap ?? '',
        startingPlace: startingPlace ?? '',
        openingStoryboardIds: options?.openingStoryboardIds ?? launch?.openingStoryboardIds ?? []
      },
      updatedAt: Date.now()
    })
    almanacId = alm.id
  } catch (err) {
    noteFailure(err, 'almanac', 'Could not create save almanac')
  }

  const saved = saves.change(save.id, (v) => ({
    ...v,
    ...(almanacId ? { almanacId } : {}),
    party: partyList,
    clock: { ...v.clock, time: startingTime },
    stand: { ...stood }
  }))

  // Execute headless opening storyboards onto the new save and player
  const openingStoryboardIds = options?.openingStoryboardIds ?? launch?.openingStoryboardIds ?? []
  if (openingStoryboardIds.length) {
    applyOpeningStoryboards(world, saved.id, player ?? null, openingStoryboardIds)
  }

  for (const use of uses) {
    try {
      wakeMapSpawners(world, use.map, use.map === startingMap)
    } catch (err) {
      noteFailure(err, 'worlds', `Could not wake spawners on ${use.map}`)
    }
  }

  return saves.get(saved.id)
}

function applyOpeningStoryboards(world: string, saveId: string, playerId: string | null, storyboardIds: string[]): void {
  for (const storyboardId of storyboardIds) {
    const board = storyboards.get(world, storyboardId) ?? storyboards.get('', storyboardId)
    if (!board) continue
    try {
      startRun({ world, storyboardId: board.id, caller: { kind: 'world_opening', ref: storyboardId, actorSheet: playerId } })
      saves.markUsed(saveId, `opening:${storyboardId}`, '')
    } catch (err) {
      noteFailure(err, 'storyboard', `Could not run opening storyboard "${storyboardId}"`)
    }
  }
}

export function copyWorldSave(world: string, name: string): GameSave {
  const from = saves.currentOrNull(world)
  const next = saves.create(world, name, true)
  if (from?.almanacId) {
    try {
      const srcAlm = almanacs.find(from.almanacId)
      if (srcAlm) {
        const cloned = almanacs.save({
          ...srcAlm,
          id: `${next.id}_${world}`,
          title: `${worlds.exists(world) ? worlds.meta(world).name : world} — ${next.name}`,
          saveId: next.id,
          updatedAt: Date.now()
        })
        return saves.change(next.id, (v) => ({ ...v, almanacId: cloned.id }))
      }
    } catch (err) {
      noteFailure(err, 'almanac', 'Could not clone save almanac')
    }
  }
  return next
}

export function adoptOldPlay(world: string): GameSave {
  if (!worlds.exists(world)) throw new WorldError(`There is no world "${world}"`)
  const save = saves.current(world) ?? createNewWorldSave(world, 'Save 1')
  const places = worlds.entities(world, PLACE_TYPE_KEY, false, 'template')
  const stood = worlds.oldStand(world)
  const standing = new Set(Object.values(stood).flatMap((list) => Object.keys(list)))
  const placed = new Map<string, string>()
  for (const { id } of sheetIds()) {
    const s = getSheet(id)
    if (s.save) continue
    if (placesIn(s.story.where, world, places).length || standing.has(id)) placed.set(id, s.story.where)
  }
  for (const [sheet, where] of placed) bring(save.id, sheet, where)
  const journeys = worlds.oldJourneys(world)
  return saves.change(save.id, (v) => ({
    ...v,
    stand: { ...v.stand, ...Object.fromEntries(Object.entries(stood).map(([map, list]) => [map, { ...Object.fromEntries(Object.entries(list).filter(([sheet]) => sheet in v.characters)), ...(v.stand[map] ?? {}) }])) },
    journeys: { ...journeys, ...v.journeys },
    board: v.board.length ? v.board : worlds.oldBoard(world)
  }))
}

export function setParty(saveId: string, members: string[]): GameSave {
  const unique = [...new Set(members.map((m) => m.trim()).filter(Boolean))]
  return saves.change(saveId, (s) => ({ ...s, party: unique }))
}

export function addPartyMember(saveId: string, sheet: string, place?: string | null, map?: string | null): GameSave {
  const save = saves.get(saveId)
  const npc = splitNpcRef(sheet)
  const actorId = npc ? npcActorId(npc.world, npc.id) : getSheet(sheet).id
  if (!npc) {
    const s = getSheet(actorId)
    if (!s.game) {
      const def = defaultCharacterGameRecord(s.title, s.id)
      if (def) setGame(s.id, def)
    }
    if (s.save !== saveId) {
      bring(saveId, actorId, place ? worldLink(save.world, PLACE_TYPE_KEY, place) : '')
    }
  }
  const latest = saves.get(saveId)
  const alreadyStanding = Object.values(latest.stand).some((m) => actorId in m)
  if (!alreadyStanding && (place || map)) {
    const uses = worlds.outlineUses(save.world)
    const targetMap =
      map ||
      (place ? uses.find((u) => Boolean(u.entrances?.[place]))?.map : null) ||
      worlds.mainMap(save.world)
    if (targetMap) {
      standAt(actorId, saveId, targetMap, place ?? '')
    }
  }
  return saves.change(saveId, (v) => {
    const current = v.party ?? []
    return current.includes(actorId) ? v : { ...v, party: [...current, actorId] }
  })
}

export function removePartyMember(saveId: string, sheet: string): GameSave {
  const npc = splitNpcRef(sheet)
  const actorId = npc ? npcActorId(npc.world, npc.id) : sheet.trim()
  return saves.change(saveId, (v) => ({
    ...v,
    party: (v.party ?? []).filter((p) => p !== actorId)
  }))
}

export function travel(sheet: string, id: string, map: string, place: string): GameSave {
  assertOutOfCombat(saves.get(id), 'travel between locations')
  return standAt(sheet, id, map, place)
}

export function standAt(sheet: string, id: string, map: string, place: string): GameSave {
  const save = saves.get(id)
  const uses = worlds.outlineUses(save.world)
  const use = uses.find((u) => u.map === map) ?? uses[0]
  if (!use) throw new WorldError(`${worlds.meta(save.world).name} has no map to arrive on.`)
  if (place && !layerOn(use, mapThingKey(PLACE_THING, place), save.flags)) throw new WorldError(`${String(worlds.entities(save.world, PLACE_TYPE_KEY, false, 'template')[place]?.Name || place)} is closed right now.`)
  const at = placeSpot(use, place) ?? arrivalSpot(save.world, use.map, save)
  const npc = splitNpcRef(sheet)
  if (npc) {
    const actorId = npcActorId(save.world, npc.id)
    const cur = npcs.get(npc.id, save.world, 'play')
    const where = place ? worldLink(save.world, PLACE_TYPE_KEY, place) : ''
    saves.change(id, (v) => {
      const prev = v.npcs[npc.id]
      const prevObj = prev && typeof prev === 'object' ? prev : {}
      return {
        ...v,
        npcs: {
          ...v.npcs,
          [npc.id]: { ...prevObj, story: { ...cur.story, where } }
        },
        stand: standOn(v.stand, actorId, use.map, at)
      }
    })
    saves.select(save.world, id)
    npcs.emit('changed', save.world)
    return wakeMapSpawners(save.world, use.map, true) ?? saves.get(id)
  }
  const s = getSheet(sheet)
  const where = place ? worldLink(save.world, PLACE_TYPE_KEY, place) : ''
  bring(id, s.id, where)
  saves.change(id, (v) => ({
    ...v,
    characters: { ...v.characters, [s.id]: { ...v.characters[s.id], where } },
    stand: standOn(v.stand, s.id, use.map, at)
  }))
  saves.select(save.world, id)
  return wakeMapSpawners(save.world, use.map, true) ?? saves.get(id)
}
