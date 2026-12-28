import { placedKey, type PlacedRef } from '@shared/effects'
import { sideOf } from '../effects/run'
import { Body, Inventory, Progression } from '@shared/game/components'
import { OnBattleEnd } from '@shared/game/signals/combat/OnBattleEnd'
import { OnBattleStart } from '@shared/game/signals/combat/OnBattleStart'
import { OnTurnEnd } from '@shared/game/signals/combat/OnTurnEnd'
import { OnTurnStart } from '@shared/game/signals/combat/OnTurnStart'
import { BattlePayload } from '@shared/game/signals/payloads/BattlePayload'
import { RoundPayload } from '@shared/game/signals/payloads/RoundPayload'
import { GameEntity, type Catalog, type EntityLookup, type EntityRecord, type TimeDef } from '@shared/game/core'
import type { FactionStance, StoredFaction } from '@shared/game/factions'
import { pointsDistanceFeet } from '@shared/game/nav'
import { contest, rollCheck, rollLine } from '@shared/game/rules'
import type { GameSave } from '@shared/game/save'
import { ITEM_TEMPLATES } from '@shared/game/templateKinds'
import {
  cleanBattleArena,
  type BattleActionImpact,
  type BattleArenaConfig,
  type BattleLogEntry,
  type BattleLogType,
  type BattleLootDrop,
  type BattleParticipant,
  type BattleRecord,
  type BattleSide,
  type BattleSnapshot,
  type BattleVictorySummary
} from '@shared/game/state/battle'
import { firstLayerImage, mapBounds, placesIn, placesOnMap, type CreatureDisposition, type CreatureSpawner, type MapLayer, type MapSpot, type Standing } from '@shared/maps'
import { mapSpace } from '@shared/mapLayers/completeMap'
import { notFound } from '@shared/errors'
import { heldInBounds, type Point } from '@shared/shapes'
import { rollDie } from '@shared/storyRolls'
import { ASSET_IDS_IN } from '@shared/ids'
import { PLACE_TYPE_KEY } from '@shared/world'
import { actorLink, npcActorId, splitNpcRef } from '@shared/worldNpcs'
import {
  awardCharacterXp,
  dropLostConcentration,
  gameCatalog,
  sheetTarget,
  type AbilityTarget
} from '../../modules/game/characters'
import { factions } from '../factions/store'
import { findSheet, getSheet, setGame } from '../library/sheets'
import { lootTablesStore } from '../lootTables/store'
import { ToolError } from '../tools/types'
import { noteFailure } from '../util/report'
import { visitOf, type DestinationRecord } from '@shared/game/crossing'
import { crossTo } from './crossing'
import { npcs } from './npcs'
import { saveInPlay } from './playLayer'
import { saves } from './saves'
import { numberValue } from '@shared/graphTypes'
import { evaluateWorldSimulation } from './simulation'
import { worlds } from './store'
import { advanceWorldTime, clockOf } from './time'
import { runLogicBoardLive } from '../logicBoards/runner'
import {
  assertActionCost,
  assertReactionAvailable,
  assertTurnActor,
  consumeReaction,
  consumeTurnCost,
  type CombatCost
} from './battleGate'

export interface BattleSlot {
  participant: BattleParticipant
  target: AbilityTarget
}

export interface BattleWorldContext {
  save: GameSave
  catalog: Catalog
  timeDef: TimeDef
  battle: BattleRecord | null
  entity(id: string): GameEntity | null
  participant(id: string): BattleParticipant | null
  allEntities(): GameEntity[]
  setBattle(next: BattleRecord | null): void
  moveStand(map: string, actorId: string, spot: MapSpot): void
  addLog(
    actorId: string,
    actorName: string,
    type: BattleLogType,
    text: string,
    extra?: { abilityName?: string; impacts?: BattleActionImpact[] }
  ): void
}

const BATTLE_LOG_LIMIT = 60

function logEntry(
  round: number,
  actorId: string,
  actorName: string,
  type: BattleLogType,
  text: string,
  extra?: { abilityName?: string; impacts?: BattleActionImpact[] }
): BattleLogEntry {
  return {
    id: crypto.randomUUID(),
    round,
    actorId,
    actorName,
    type,
    text,
    timestamp: Date.now(),
    ...(extra?.abilityName ? { abilityName: extra.abilityName } : {}),
    ...(extra?.impacts?.length ? { impacts: extra.impacts } : {})
  }
}

function placeBackdropOf(worldId: string, placeKey: string | null, layers: readonly MapLayer[]): { placeName: string | null; backdropImage: string | null } {
  let placeName: string | null = null
  let placeImg: string | null = null
  if (placeKey) {
    const placeEntity = worlds.entities(worldId, PLACE_TYPE_KEY)[placeKey]
    if (placeEntity) {
      const rawName = placeEntity.name ?? placeEntity.Name
      placeName = typeof rawName === 'string' && rawName.trim() ? rawName.trim() : placeKey
      const rawImg = placeEntity.Backdrop ?? placeEntity.image ?? placeEntity.Image ?? placeEntity.Picture ?? placeEntity.picture
      placeImg = typeof rawImg === 'string' && rawImg.trim() ? rawImg.trim() : null
      if (!placeImg && typeof placeEntity.Files === 'string') {
        const match = placeEntity.Files.match(ASSET_IDS_IN)
        if (match?.[0]) placeImg = match[0]
      }
    } else {
      placeName = placeKey
    }
  }
  return {
    placeName,
    backdropImage: placeImg ?? firstLayerImage(layers)
  }
}

function appendBattleLog(logs: BattleLogEntry[], entry: BattleLogEntry): BattleLogEntry[] {
  return [...logs.slice(-(BATTLE_LOG_LIMIT - 1)), entry]
}

function factionMap(worldId?: string | null): Map<string, StoredFaction> {
  return new Map(factions.list(worldId, 'play').map((f) => [f.id, f]))
}

function stanceBetween(byId: Map<string, StoredFaction>, fromId: string, toId: string): FactionStance {
  const from = byId.get(fromId)
  const to = byId.get(toId)
  if (from && to) {
    if (from.id === to.id) return 'allied'
    if (to.id in from.relations) return from.relations[to.id]
    if (from.id in to.relations) return to.relations[from.id]
    return from.defaultStance
  }
  if (from) return from.defaultStance
  if (to) return to.defaultStance
  return 'neutral'
}

function resolveSideFor(
  partyFactions: string[],
  entityFaction: string,
  disposition: CreatureDisposition | undefined,
  byId: Map<string, StoredFaction>,
  explicitHostile: boolean
): BattleSide | null {
  if (explicitHostile) return 'hostile'
  if (!entityFaction) {
    if (disposition === 'hostile') return 'hostile'
    if (disposition === 'friendly') return 'ally'
    return null
  }
  if (partyFactions.includes(entityFaction)) return 'party'
  for (const pf of partyFactions) {
    const stance = stanceBetween(byId, entityFaction, pf)
    if (stance === 'hostile') return 'hostile'
    if (stance === 'allied') return 'ally'
  }
  return disposition === 'hostile' ? 'hostile' : null
}

function computeVictorySummary(
  worldId: string,
  battle: BattleRecord,
  entitiesById: Map<string, GameEntity>,
  cat: Catalog
): BattleVictorySummary {
  let goldAwarded = 0
  const itemCounts = new Map<string, BattleLootDrop>()
  const defeatedNames: string[] = []
  const party = battle.queue.filter((q) => q.side === 'party').flatMap((q) => {
    const member = entitiesById.get(q.id)
    return member ? [{ id: q.id, member, earned: 0 }] : []
  })

  for (const p of battle.queue) {
    if (p.side !== 'hostile') continue
    const ent = entitiesById.get(p.id)
    if (!ent) continue
    const body = ent.comp(Body)
    if (!body?.isDead) continue
    defeatedNames.push(ent.name)

    for (const share of party) {
      try {
        share.earned += share.member.comp(Progression)?.defeatXp(ent, body.max()) ?? 0
      } catch (err) {
        noteFailure(err, 'game', `Could not work out the XP ${share.member.name} earns for ${ent.name}`)
      }
    }

    const bag = ent.comp(Inventory)
    if (bag && bag.gold > 0) goldAwarded += Math.floor(bag.gold)

    const npcRef = splitNpcRef(p.id)
    const lootTableId = npcRef ? npcs.find(npcRef.id, worldId, 'play')?.lootTableId : null
    if (lootTableId) {
      try {
        const drop = lootTablesStore.roll(lootTableId)
        goldAwarded += Math.max(0, Math.floor(drop.gold))
        for (const it of drop.items) {
          const tpl = cat.template(ITEM_TEMPLATES, it.itemId)
          const label = String(tpl?.label || it.itemId)
          const prev = itemCounts.get(it.itemId)
          itemCounts.set(it.itemId, { id: it.itemId, label, count: (prev?.count ?? 0) + it.quantity })
        }
      } catch (err) {
        noteFailure(err, 'game', `Could not roll loot table ${lootTableId}`)
      }
    }
  }

  const xpShares = Object.fromEntries(party.map((s) => [s.id, Math.round(s.earned / party.length)]))
  return {
    xpAwarded: Object.values(xpShares).reduce((a, b) => a + b, 0),
    xpShares,
    goldAwarded,
    items: [...itemCounts.values()],
    defeatedNames
  }
}

/**
 * Mounts all battle participants into one shared EntityLookup (`GameEntity.world`),
 * executes `fn`, drops lost concentration across all entities, and persists state atomically.
 */
export function withBattleWorld<T>(
  worldId: string,
  fn: (ctx: BattleWorldContext) => T,
  extraIds: { sheets?: string[]; creatures?: string[]; placed?: PlacedRef[] } = {}
): T {
  const initialSave = saveInPlay(worldId, true)
  if (!initialSave) throw new ToolError('This world has no save in play.')
  const cat = gameCatalog()
  const timeDef = clockOf(initialSave)
  let currentBattle: BattleRecord | null = initialSave.battle ?? null

  const targets = new Map<string, AbilityTarget>()
  const entitiesById = new Map<string, GameEntity>()
  const entitiesByUid = new Map<string, GameEntity>()
  const idByUid = new Map<string, string>()
  const pendingMoves = new Map<string, { map: string; spot: MapSpot }>()

  const register = (id: string) => {
    if (targets.has(id)) return
    try {
      const candidate = splitNpcRef(id) ? id : (findSheet(id, worldId) ?? npcActorId(worldId, id))
      const resolvedId = findSheet(candidate, worldId) ?? id
      const resolved = sheetTarget(resolvedId, cat)
      resolved.entity.link = actorLink(resolvedId)
      targets.set(id, resolved)
      entitiesById.set(id, resolved.entity)
      if (resolvedId !== id) entitiesById.set(resolvedId, resolved.entity)
      entitiesByUid.set(resolved.entity.uid, resolved.entity)
      idByUid.set(resolved.entity.uid, id)
    } catch (err) {
      noteFailure(err, 'game', `Could not mount combatant ${id}`)
    }
  }

  for (const p of currentBattle?.queue ?? []) register(p.id)
  for (const id of extraIds.sheets ?? []) register(id)
  for (const id of extraIds.creatures ?? []) register(id)
  const placedIds = new Set<string>()
  for (const at of extraIds.placed ?? []) {
    const id = placedKey(at)
    if (targets.has(id)) continue
    const side = sideOf(worldId, { placed: at })
    targets.set(id, { entity: side.entity, title: side.entity.name, persist: side.persist })
    entitiesById.set(id, side.entity)
    entitiesByUid.set(side.entity.uid, side.entity)
    idByUid.set(side.entity.uid, id)
    placedIds.add(id)
  }

  const lookup: EntityLookup = {
    find: (uid) => entitiesByUid.get(uid) ?? entitiesById.get(uid) ?? null,
    tryReaction: (uid) => {
      if (!currentBattle || currentBattle.status !== 'active') return true
      const participantId = idByUid.get(uid) ?? uid
      if (!assertReactionAvailable(currentBattle, participantId)) return false
      currentBattle = consumeReaction(currentBattle, participantId)
      return true
    }
  }
  const all = [...entitiesById.values()]
  for (const e of all) e.world = lookup
  for (const e of all) e.start()

  try {
    const ctx: BattleWorldContext = {
      save: initialSave,
      catalog: cat,
      timeDef,
      get battle() {
        return currentBattle
      },
      entity: (id) => entitiesById.get(id) ?? null,
      participant: (id) => currentBattle?.queue.find((p) => p.id === id) ?? null,
      allEntities: () => [...all],
      setBattle: (next) => {
        currentBattle = next
      },
      moveStand: (map, actorId, spot) => {
        pendingMoves.set(actorId, { map, spot })
      },
      addLog: (actorId, actorName, type, text, extra) => {
        if (!currentBattle) return
        currentBattle = {
          ...currentBattle,
          logs: appendBattleLog(currentBattle.logs, logEntry(currentBattle.round, actorId, actorName, type, text, extra))
        }
      }
    }

    const result = fn(ctx)

    // Evaluate concentration loss across all live entities before persisting
    dropLostConcentration(all)

    // Persist mutated entities (sheets and world NPCs sync automatically via sheetTarget.persist)
    for (const [id, target] of targets) {
      if (
        currentBattle?.queue.some((p) => p.id === id) ||
        extraIds.sheets?.includes(id) ||
        extraIds.creatures?.includes(id) ||
        placedIds.has(id)
      ) {
        target.persist()
      }
    }

    const latest = saveInPlay(worldId, true) ?? initialSave
    let updatedStand = latest.stand
    if (pendingMoves.size > 0) {
      updatedStand = { ...latest.stand }
      for (const [actorId, move] of pendingMoves) {
        const mapStand = { ...(updatedStand[move.map] ?? {}) }
        mapStand[actorId] = move.spot
        updatedStand[move.map] = mapStand
      }
    }

    // Sync alive state & outcomes if battle still active
    if (currentBattle && currentBattle.status === 'active') {
      const livingParty = currentBattle.queue.filter((p) => (p.side === 'party' || p.side === 'ally') && !entitiesById.get(p.id)?.comp(Body)?.isDead)
      const livingHostiles = currentBattle.queue.filter((p) => p.side === 'hostile' && !entitiesById.get(p.id)?.comp(Body)?.isDead)
      if (livingHostiles.length === 0) {
        const victorySummary = computeVictorySummary(worldId, currentBattle, entitiesById, cat)
        currentBattle = {
          ...currentBattle,
          status: 'victory',
          victorySummary,
          logs: appendBattleLog(currentBattle.logs, logEntry(currentBattle.round, 'system', 'Combat', 'info', 'All hostile combatants defeated — Victory!'))
        }
        for (const e of all) e.emit(OnBattleEnd, BattlePayload.of({ status: 'victory' }))
      } else if (livingParty.length === 0) {
        currentBattle = {
          ...currentBattle,
          status: 'defeat',
          logs: appendBattleLog(currentBattle.logs, logEntry(currentBattle.round, 'system', 'Combat', 'info', 'The party has fallen — Defeat.'))
        }
        for (const e of all) e.emit(OnBattleEnd, BattlePayload.of({ status: 'defeat' }))
      }
    }

    saves.write({
      ...latest,
      stand: updatedStand,
      battle: currentBattle
    })

    return result
  } finally {
    for (const e of all) e.stop()
  }
}

function rollInitiativeValue(entity: GameEntity, cat: Catalog, timeDef: TimeDef): number {
  const checkDef = cat.check(timeDef.initiativeCheck)
  if (!checkDef) throw new ToolError(`The initiative check "${timeDef.initiativeCheck}" is not defined.`)
  return rollCheck(entity, checkDef, rollDie).total
}

function spawnerRadiusFor(spawners: CreatureSpawner[] | undefined, save: GameSave, creatureId: string): number {
  const rec = save.records['spawners']
  if (!rec || !spawners?.length) return 0
  for (const [spawnerId, val] of Object.entries(rec)) {
    if (val && typeof val === 'object' && (val as { creature?: unknown }).creature === creatureId) {
      const spawner = spawners.find((s) => s.id === spawnerId)
      return Math.max(0, spawner?.triggerRadius ?? 0)
    }
  }
  return 0
}

/**
 * Starts a turn-based combat encounter on `GameSave.battle`, gathering the initiating actor,
 * targeted entities, same-room / nearby hostile factions, and party allies into initiative order.
 */
export function startBattle(opts: {
  world: string
  map: string
  initiatorId: string
  targetIds: string[]
  initialActionSpent?: CombatCost
  arena?: BattleArenaConfig | null
}): GameSave {
  let save = saveInPlay(opts.world, true)
  if (!save) throw new ToolError('This world has no save in play.')
  if (save.battle?.status === 'active') return save
  // Automatically clear any stale completed battle (defeat/victory/fled) so walking into combat never re-opens a dead state
  if (save.battle) {
    save = endBattle(opts.world)
  }

  const uses = worlds.mapOutlineList(opts.world).map(o => o.use)
  const mapData = uses.find(u => u.map === opts.map)?.instance
  if (!mapData) throw new ToolError('Map is not attached to this world: ' + opts.map)
  const standMap = save.stand[opts.map] ?? {}
  const cat = gameCatalog()
  const timeDef = clockOf(save)
  const byId = factionMap(opts.world)

  const anchorId = opts.targetIds[0] ?? opts.initiatorId
  const anchor = [anchorId, opts.initiatorId, ...opts.targetIds, ...(save.party ?? [])].map((id) => standMap[id]).find(Boolean)
  if (!anchor) throw new ToolError('Nobody in this fight stands on ' + opts.map + '.')
  const anchorAt = anchor.at
  // A fight is in one map layer: only those standing in it can join.
  const space = mapSpace(mapData, anchor.layer)

  const explicitParty = save.party?.length ? save.party : [opts.initiatorId]
  const partySheets = explicitParty.filter((id) => standMap[id]?.layer === space.space || id === opts.initiatorId)
  if (!partySheets.includes(opts.initiatorId) && findSheet(opts.initiatorId, opts.world)) {
    partySheets.unshift(opts.initiatorId)
  }
  const partyFactions = partySheets.map((id) => getSheet(id).faction ?? '').filter(Boolean)

  // Guard: do not enter combat when every party member with a Game record is downed
  const livingPartyCount = partySheets.filter((sheetId) => {
    const s = getSheet(sheetId)
    if (!s.game) return true
    const hp = GameEntity.fromRecord(s.game, cat).comp(Body)
    return !hp || (!hp.isDead && hp.get() > 0)
  }).length
  if (livingPartyCount === 0) {
    throw new ToolError('Your party is downed — recover at a rest point or heal before entering combat.')
  }

  const places = worlds.entities(opts.world, PLACE_TYPE_KEY, false)
  const actorPlace = (id: string, where: string) => {
    const visit = visitOf(save, id)
    if (visit?.map === opts.map) return visit.place
    return placesOnMap(uses, opts.map, placesIn(where, opts.world, places))[0]
  }
  const anchorSheet = findSheet(anchorId, opts.world)
  const anchorPlace = actorPlace(anchorId, save.characters[anchorId]?.where ?? (anchorSheet ? getSheet(anchorSheet).story.where : ''))

  const targetSet = new Set(opts.targetIds)
  const sheetIdsToMount = new Set<string>(partySheets)
  const candidateMeta = new Map<string, { kind: 'sheet'; faction: string; side: BattleSide }>()

  for (const sheetId of partySheets) {
    const s = getSheet(sheetId)
    candidateMeta.set(sheetId, { kind: 'sheet', faction: s.faction ?? '', side: 'party' })
  }

  const withinEncounter = (at: Point, explicit: boolean, extraRadius = 0): boolean => {
    if (explicit) return true
    const radius = Math.max(timeDef.encounterJoinRadius, extraRadius)
    if (radius <= 0) return false
    return pointsDistanceFeet(anchorAt, at, mapData.tile.w, timeDef.tileFeet) <= radius
  }

  for (const [tokenId, st] of Object.entries(standMap)) {
    if (candidateMeta.has(tokenId) || st.layer !== space.space) continue
    const explicit = targetSet.has(tokenId)
    const resolvedId = findSheet(tokenId, opts.world)
    if (!resolvedId) continue
    if (tokenId in save.characters && partySheets.includes(tokenId)) continue
    const sheet = getSheet(resolvedId)
    if (sheet.game && GameEntity.fromRecord(sheet.game, cat).comp(Body)?.isDead) continue
    const npcRef = splitNpcRef(resolvedId)
    const disp = npcRef ? npcs.find(npcRef.id, opts.world, 'play')?.disposition : undefined
    const side = resolveSideFor(partyFactions, sheet.faction ?? '', disp, byId, explicit)
    const samePlace = anchorPlace && actorPlace(tokenId, save.characters[tokenId]?.where ?? sheet.story.where) === anchorPlace
    if (!samePlace && !withinEncounter(st.at, explicit, spawnerRadiusFor(space.spawners, save, tokenId))) continue
    if (side === 'hostile' || side === 'ally' || explicit) {
      sheetIdsToMount.add(tokenId)
      candidateMeta.set(tokenId, { kind: 'sheet', faction: sheet.faction ?? '', side: explicit ? 'hostile' : side! })
    }
  }

  withBattleWorld(
    opts.world,
    (ctx) => {
      const rolled: BattleParticipant[] = []
      const snapshotRecords: Record<string, EntityRecord> = {}
      const snapshotStand: Record<string, Standing> = {}
      for (const [id, meta] of candidateMeta) {
        const entity = ctx.entity(id)
        if (!entity || entity.comp(Body)?.isDead) continue
        snapshotRecords[id] = entity.toRecord()
        if (standMap[id]) snapshotStand[id] = { ...standMap[id], at: { ...standMap[id].at } }
        rolled.push({
          id,
          kind: meta.kind,
          faction: meta.faction,
          side: meta.side,
          initiative: rollInitiativeValue(entity, ctx.catalog, ctx.timeDef)
        })
      }

      rolled.sort((a, b) => {
        if (b.initiative !== a.initiative) return b.initiative - a.initiative
        if (a.side === 'party' && b.side !== 'party') return -1
        if (a.side !== 'party' && b.side === 'party') return 1
        return 0
      })

      if (!rolled.length) throw new ToolError('No living combatants found to start battle.')
      if (!rolled.some((p) => p.side === 'party' || p.side === 'ally')) {
        throw new ToolError('No living party member is available to enter combat.')
      }
      const first = rolled[0]
      const firstEntity = ctx.entity(first.id)
      const backdrop = placeBackdropOf(opts.world, anchorPlace, space.layers)

      const openingSpentAction = opts.initialActionSpent === 'action' && first.id === opts.initiatorId
      const openingSpentBonus = opts.initialActionSpent === 'bonus' && first.id === opts.initiatorId

      const snapshot: BattleSnapshot = {
        takenAt: Date.now(),
        clockTime: save.clock.time,
        map: opts.map,
        records: snapshotRecords,
        stand: snapshotStand
      }

      const cleanArena = cleanBattleArena(opts.arena)
      const battle: BattleRecord = {
        id: crypto.randomUUID(),
        map: opts.map,
        layer: space.space,
        ...(anchorPlace ? { placeKey: anchorPlace } : {}),
        ...(backdrop.placeName ? { placeName: backdrop.placeName } : {}),
        ...(backdrop.backdropImage ? { backdropImage: backdrop.backdropImage } : {}),
        round: 1,
        activeIndex: 0,
        status: 'active',
        queue: rolled,
        economy: {
          actionUsed: openingSpentAction,
          bonusActionUsed: openingSpentBonus,
          reactionUsedBy: {}
        },
        logs: [
          logEntry(
            1,
            'system',
            'Combat',
            'info',
            `Battle started! Turn order: ${rolled.map((p) => `${ctx.entity(p.id)?.name ?? p.id} (${p.initiative})`).join(', ')}.`
          )
        ],
        snapshot,
        ...(cleanArena ? { arena: cleanArena } : {})
      }
      ctx.setBattle(battle)

      for (const p of rolled) ctx.entity(p.id)?.emit(OnBattleStart, BattlePayload.of({ battle: battle.id }))
      firstEntity?.emit(OnTurnStart, RoundPayload.of({ round: 1 }))
    },
    { sheets: [...sheetIdsToMount] }
  )

  return saveInPlay(opts.world, false)!
}

/** Joins additional living participants (e.g. proximity ambush or summoned unit) into an active battle. */
export function joinBattle(worldId: string, entries: { id: string; kind: 'sheet' | 'creature'; side?: BattleSide }[]): GameSave {
  const save = saveInPlay(worldId, true)
  if (!save?.battle || save.battle.status !== 'active') throw new ToolError('No active battle to join.')
  const sheets = entries.map((e) => e.id)

  withBattleWorld(
    worldId,
    (ctx) => {
      const battle = ctx.battle
      if (!battle) return
      const existing = new Set(battle.queue.map((p) => p.id))
      const added: BattleParticipant[] = []
      const byId = factionMap(worldId)
      const partyFactions = battle.queue.filter((p) => p.side === 'party').map((p) => p.faction).filter(Boolean)

      for (const entry of entries) {
        if (existing.has(entry.id)) continue
        const entity = ctx.entity(entry.id)
        if (!entity || entity.comp(Body)?.isDead) continue
        const resolvedId = findSheet(entry.id, worldId) ?? entry.id
        const sheet = findSheet(resolvedId, worldId) ? getSheet(resolvedId) : null
        const faction = sheet?.faction ?? ''
        const npcRef = splitNpcRef(resolvedId)
        const disp = npcRef ? npcs.find(npcRef.id, worldId, 'play')?.disposition : undefined
        const side = entry.side ?? resolveSideFor(partyFactions, faction, disp, byId, false) ?? 'hostile'
        const participant: BattleParticipant = {
          id: entry.id,
          kind: 'sheet',
          faction,
          side,
          initiative: rollInitiativeValue(entity, ctx.catalog, ctx.timeDef)
        }
        added.push(participant)
        entity.emit(OnBattleStart, BattlePayload.of({ battle: battle.id }))
        ctx.addLog(participant.id, entity.name, 'info', `${entity.name} joined the battle (Initiative ${participant.initiative}).`)
      }
      if (added.length) {
        ctx.setBattle({ ...battle, queue: [...battle.queue, ...added] })
      }
    },
    { sheets }
  )

  return saveInPlay(worldId, false)!
}

/**
 * Advances the active battle turn inside an active `BattleWorldContext` (for both player End Turn and AI step cleanup):
 * emits OnTurnEnd, handles round wrap + Buffs/Clock advancement, refreshes economy, and emits OnTurnStart.
 */
export function advanceTurnInContext(ctx: BattleWorldContext): void {
  const battle = ctx.battle
  if (!battle || battle.status !== 'active' || !battle.queue.length) return

  const ending = battle.queue[battle.activeIndex]
  const endingEntity = ending ? ctx.entity(ending.id) : null
  endingEntity?.emit(OnTurnEnd, RoundPayload.of({ round: battle.round }))

  const livingParty = battle.queue.filter((p) => (p.side === 'party' || p.side === 'ally') && !ctx.entity(p.id)?.comp(Body)?.isDead)
  const livingHostiles = battle.queue.filter((p) => p.side === 'hostile' && !ctx.entity(p.id)?.comp(Body)?.isDead)
  if (livingHostiles.length === 0 || livingParty.length === 0) return

  let nextIndex = (battle.activeIndex + 1) % battle.queue.length
  let attempts = 0
  while (ctx.entity(battle.queue[nextIndex].id)?.comp(Body)?.isDead && attempts < battle.queue.length) {
    nextIndex = (nextIndex + 1) % battle.queue.length
    attempts++
  }

  const wrapped = nextIndex <= battle.activeIndex
  const nextRound = wrapped ? battle.round + 1 : battle.round
  const nextActor = battle.queue[nextIndex]
  const nextEntity = ctx.entity(nextActor.id)

  if (wrapped && ctx.timeDef.roundSeconds > 0) {
    // Tick battle buffs cleanly for all mounted entities in combat
    for (const p of battle.queue) {
      const e = ctx.entity(p.id)
      if (!e || e.comp(Body)?.isDead) continue
      e.tickSim(ctx.timeDef.roundSeconds)
    }
    const nonBattleSheets = Object.keys(ctx.save.characters).filter((id) => !battle.queue.some((p) => p.id === id))
    try {
      advanceWorldTime(ctx.save.id, ctx.timeDef.roundSeconds, 'round', nonBattleSheets, { skipTurnSignals: true })
    } catch (err) {
      noteFailure(err, 'game', 'Could not advance world clock on combat round wrap')
    }
  }

  const nextReactions = { ...battle.economy.reactionUsedBy, [nextActor.id]: false }
  const nextBattle: BattleRecord = {
    ...battle,
    round: nextRound,
    activeIndex: nextIndex,
    economy: {
      actionUsed: false,
      bonusActionUsed: false,
      reactionUsedBy: nextReactions
    },
    logs: appendBattleLog(
      battle.logs,
      logEntry(nextRound, nextActor.id, nextEntity?.name ?? nextActor.id, 'turn', `Round ${nextRound}: ${nextEntity?.name ?? nextActor.id}'s turn.`)
    )
  }
  ctx.setBattle(nextBattle)
  nextEntity?.emit(OnTurnStart, RoundPayload.of({ round: nextRound }))
}

/** Player-facing End Turn IPC. */
export function endTurn(worldId: string): GameSave {
  withBattleWorld(worldId, (ctx) => {
    const battle = ctx.battle
    if (!battle || battle.status !== 'active') throw new ToolError('No active battle.')
    const active = battle.queue[battle.activeIndex]
    assertTurnActor(battle, active.id, true)
    advanceTurnInContext(ctx)
  })
  return saveInPlay(worldId, false)!
}

/** Uses a configurable CheckDef (opposed by `TimeDef.parleyDefenseCheck`) to negotiate truce or recruit an opponent. */
export function parleyInBattle(opts: {
  world: string
  targetId: string
  mode: 'truce' | 'recruit'
  checkId?: string
}): GameSave {
  withBattleWorld(opts.world, (ctx) => {
    const battle = ctx.battle
    if (!battle || battle.status !== 'active') throw new ToolError('No active battle.')
    const active = battle.queue[battle.activeIndex]
    assertTurnActor(battle, active.id, true)
    assertActionCost(battle, 'action')

    const actor = ctx.entity(active.id)
    const target = battle.queue.find((p) => p.id === opts.targetId)
    const targetEnt = target ? ctx.entity(target.id) : null
    if (!actor || !target || !targetEnt) throw new ToolError('Target is not in this battle.')
    if (target.side !== 'hostile') throw new ToolError(`${targetEnt.name} is already not hostile.`)

    const speakerId = opts.checkId || ctx.timeDef.parleyCheck
    const speakerCheck = ctx.catalog.check(speakerId)
    if (!speakerCheck) throw new ToolError(`The parley check "${speakerId}" is not defined.`)
    const defenseCheck = ctx.catalog.check(ctx.timeDef.parleyDefenseCheck)
    if (!defenseCheck) throw new ToolError(`The parley defence check "${ctx.timeDef.parleyDefenseCheck}" is not defined.`)

    const speakerRoll = rollCheck(actor, speakerCheck, rollDie)
    const targetRoll = rollCheck(targetEnt, defenseCheck, rollDie)
    const outcome = contest(speakerRoll, { roll: targetRoll })
    const summary = `${rollLine(actor.name, speakerRoll)} vs ${rollLine(targetEnt.name, targetRoll)}`

    let next = consumeTurnCost(battle, 'action')
    if (!outcome.passed) {
      ctx.setBattle(next)
      ctx.addLog(active.id, actor.name, 'parley', `${summary} — failed.`)
      return
    }

    if (opts.mode === 'recruit') {
      next = {
        ...next,
        queue: next.queue.map((p) => (p.id === target.id ? { ...p, side: 'ally', faction: active.faction || p.faction } : p))
      }
      ctx.setBattle(next)
      ctx.addLog(active.id, actor.name, 'parley', `${summary} — ${targetEnt.name} agrees to stand with your party!`)
    } else {
      next = {
        ...next,
        queue: next.queue.filter((p) => p.id !== target.id)
      }
      ctx.setBattle(next)
      ctx.addLog(active.id, actor.name, 'parley', `${summary} — truce agreed with ${targetEnt.name}.`)
    }
  })
  return saveInPlay(opts.world, false)!
}

function displacePartyFromHostiles(save: GameSave, battle: BattleRecord): Record<string, Record<string, Standing>> {
  const mapStand = { ...(save.stand[battle.map] ?? {}) }
  const hostiles = battle.queue
    .filter((p) => p.side === 'hostile')
    .map((p) => mapStand[p.id])
    .filter((st): st is Standing => st?.layer === battle.layer)
    .map((st) => st.at)
  if (!hostiles.length) return save.stand

  const cx = hostiles.reduce((s, p) => s + p.x, 0) / hostiles.length
  const cy = hostiles.reduce((s, p) => s + p.y, 0) / hostiles.length
  const map = worlds.outlineUse(save.world, battle.map)?.instance
  if (!map) throw notFound(new ToolError(`This world has no map ${battle.map} to fall back on.`))
  const bounds = mapBounds(mapSpace(map, battle.layer))
  const edge = Math.max(map.tile.w, map.tile.h)

  for (const p of battle.queue) {
    if (p.side !== 'party') continue
    const st = mapStand[p.id]
    if (st?.layer !== battle.layer) continue
    const dx = st.at.x - cx
    const dy = st.at.y - cy
    const dist = Math.hypot(dx, dy)
    const nx = dist > 1 ? dx / dist : 1
    const ny = dist > 1 ? dy / dist : 0
    mapStand[p.id] = { ...st, at: heldInBounds({ x: Math.round(cx + nx * 192), y: Math.round(cy + ny * 192) }, bounds, edge) }
  }
  return { ...save.stand, [battle.map]: mapStand }
}

function revivePartyMembers(
  worldId: string,
  partyIds: string[],
  cat: Catalog,
  fractionFn: (ent: GameEntity) => number
): void {
  for (const id of partyIds) {
    const resolved = findSheet(id, worldId) ?? id
    const s = getSheet(resolved)
    if (!s.game) continue
    const ent = GameEntity.fromRecord(s.game, cat)
    ent.start()
    try {
      const hp = ent.comp(Body)
      if (!hp) continue
      const frac = Math.max(0.01, Math.min(1, fractionFn(ent)))
      const targetHp = Math.max(1, Math.round(hp.max() * frac))
      if (hp.isDead || hp.get() <= 0) {
        hp.revive(frac)
        if (hp.get() < targetHp) hp.set(targetHp)
      } else if (hp.get() < targetHp) {
        hp.set(targetHp)
      }
      setGame(s.id, ent.toRecord())
    } finally {
      ent.stop()
    }
  }
}

function recoveryRateOf(ent: GameEntity): number {
  const raw = ent.comp(Body)?.value('recovery_rate')
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) return Math.max(0.05, Math.min(1, raw))
  return 0.5
}

/** Flees active battle on a party turn, displacing the party clear of aggro and granting combatGrace. */
export function fleeBattle(worldId: string): GameSave {
  withBattleWorld(worldId, (ctx) => {
    const battle = ctx.battle
    if (!battle || battle.status !== 'active') throw new ToolError('No active battle.')
    const active = battle.queue[battle.activeIndex]
    assertTurnActor(battle, active.id, true)
    const actor = ctx.entity(active.id)
    ctx.addLog(active.id, actor?.name ?? active.id, 'info', `${actor?.name ?? active.id} withdrew the party from combat.`)
    ctx.setBattle({ ...ctx.battle!, status: 'fled' })
    for (const e of ctx.allEntities()) e.emit(OnBattleEnd, BattlePayload.of({ status: 'fled' }))
  })
  const latest = saveInPlay(worldId, true)
  if (latest?.battle) {
    const displaced = displacePartyFromHostiles(latest, latest.battle)
    saves.write({
      ...latest,
      stand: displaced,
      combatGrace: { until: latest.clock.time + 180, map: latest.battle.map }
    })
  }
  return saveInPlay(worldId, false)!
}

/** Claims victory XP, gold, and loot drops, removes defeated non-party tokens, clears battle, and runs simulation cascade. */
export function claimBattleVictory(worldId: string): GameSave {
  const save = saveInPlay(worldId, true)
  if (!save) throw new ToolError('This world has no save in play.')
  const battle = save.battle
  if (!battle) return save
  const cat = gameCatalog()

  const summary = battle.victorySummary
  const partyIds = battle.queue.filter((p) => p.side === 'party').map((p) => p.id)

  if (summary && partyIds.length) {
    for (const sheetId of partyIds) {
      const share = summary.xpShares[sheetId] ?? 0
      if (share > 0) {
        try {
          awardCharacterXp(sheetId, { amount: share, reason: 'Battle victory' })
        } catch (err) {
          noteFailure(err, 'game', `Could not award victory XP to ${sheetId}`)
        }
      }
    }

    const leaderId = partyIds[0]
    const leaderSheet = findSheet(leaderId, worldId) ? getSheet(findSheet(leaderId, worldId)!) : null
    if (leaderSheet?.game && (summary.goldAwarded > 0 || summary.items.length > 0)) {
      const ent = GameEntity.fromRecord(leaderSheet.game, cat)
      const bag = ent.comp(Inventory)
      if (bag) {
        if (summary.goldAwarded > 0) bag.changeGold(summary.goldAwarded)
        for (const drop of summary.items) {
          const tpl = cat.template(ITEM_TEMPLATES, drop.id)
          if (tpl) bag.give(tpl, drop.count)
        }
        setGame(leaderSheet.id, ent.toRecord())
      }
    }
  }

  const ended = endBattle(worldId)
  evaluateWorldSimulation(worldId, 'battle_victory', { mapId: battle.map })
  if (battle.arena?.sourceBoardId && battle.arena.sourceNodeId) {
    void runLogicBoardLive({
      worldId,
      boardId: battle.arena.sourceBoardId,
      triggererId: partyIds[0] || undefined,
      sourceId: `battle_victory:${battle.id}`,
      signal: 'battle_victory',
      boardInputs: battle.arena.sourceInputs,
      resumeFrom: {
        nodeId: battle.arena.sourceNodeId,
        port: 'onVictory',
        outputs: {
          floorOut: numberValue('int', [battle.arena.floor ?? 1]),
          xp: numberValue('int', [summary?.xpAwarded ?? 0]),
          gold: numberValue('int', [summary?.goldAwarded ?? 0])
        }
      }
    }).catch((err) => noteFailure(err, 'logicBoard', `Could not resume Victory exec on "${battle.arena?.sourceBoardId}"`))
  }
  return saveInPlay(worldId, false) ?? ended
}

/** Restores the pre-battle snapshot (HP, resources, buffs, positions, clock) and restarts Round 1 fresh. */
export function retryBattle(worldId: string): GameSave {
  const save = saveInPlay(worldId, true)
  if (!save?.battle) throw new ToolError('No battle to retry.')
  const battle = save.battle
  const snap = battle.snapshot
  const cat = gameCatalog()

  if (snap) {
    for (const [actorId, record] of Object.entries(snap.records)) {
      const resolved = findSheet(actorId, worldId) ?? actorId
      try {
        setGame(resolved, record)
      } catch (err) {
        noteFailure(err, 'game', `Could not restore pre-battle snapshot for ${actorId}`)
      }
    }
    const latest = saveInPlay(worldId, true) ?? save
    const restoredStand = {
      ...latest.stand,
      [snap.map]: { ...(latest.stand[snap.map] ?? {}), ...snap.stand }
    }
    saves.write({
      ...latest,
      clock: { time: snap.clockTime },
      stand: restoredStand,
      battle: null
    })
  } else {
    // Fallback if no snapshot exists: revive party & clear battle
    const partyIds = battle.queue.filter((p) => p.side === 'party').map((p) => p.id)
    revivePartyMembers(worldId, partyIds, cat, () => 1)
    saves.write({ ...save, battle: null })
  }

  const partyIds = battle.queue.filter((p) => p.side === 'party').map((p) => p.id)
  const hostileIds = battle.queue.filter((p) => p.side === 'hostile').map((p) => p.id)
  const initiatorId = partyIds[0] ?? battle.queue[0]?.id
  if (!initiatorId || !hostileIds.length) return saveInPlay(worldId, false)!

  return startBattle({
    world: worldId,
    map: battle.map,
    initiatorId,
    targetIds: hostileIds,
    ...(battle.arena ? { arena: battle.arena } : {})
  })
}

/**
 * Defeat Option 1: Revives fallen party members at partial HP governed by `recovery_rate`,
 * moves them to `save.respawn` (last rest point), leaves undefeated enemies intact,
 * sets combatGrace, advances recovery time, clears battle, and returns to Explore.
 */
export function wakeAtRestPoint(worldId: string): GameSave {
  const save = saveInPlay(worldId, true)
  if (!save?.battle) throw new ToolError('No battle to resolve.')
  const battle = save.battle
  const cat = gameCatalog()
  const timeDef = clockOf(save)

  const partyIds = save.party?.length
    ? save.party
    : battle.queue.filter((p) => p.side === 'party').map((p) => p.id)

  revivePartyMembers(worldId, partyIds, cat, (ent) => recoveryRateOf(ent))

  const latest = saveInPlay(worldId, true) ?? save
  const { respawn } = latest
  const recoverySeconds = Math.max(1800, Math.round((timeDef.longRestSeconds || 28800) / 2))
  const graceOn = (map: string) => ({ until: latest.clock.time + recoverySeconds + 300, map })
  saves.write({ ...latest, battle: null, combatGrace: graceOn(battle.map) })
  // With no rest point (or one that is gone), the party wakes where the battle's map says arrivals stand.
  const wake = (to: DestinationRecord, also?: (s: GameSave) => GameSave) => crossTo(worldId, { who: partyIds, to, by: 'Waking up', seconds: 0 }, { save: latest.id, spread: true, also })
  const atRest: DestinationRecord | null = respawn ? { type: 'spot', point: { map: respawn.map, layer: respawn.layer, at: respawn.at, ...(respawn.placeKey ? { place: respawn.placeKey } : {}) } } : null
  let fallbackMap = battle.map
  try {
    if (atRest && respawn) {
      wake(atRest, (s) => ({ ...s, combatGrace: graceOn(respawn.map), cameFrom: { ...s.cameFrom, ...respawn.cameFrom } }))
      fallbackMap = respawn.map
    }
  } catch (err) {
    noteFailure(err, 'worlds', `Could not wake at ${respawn?.label}`)
  }
  if (fallbackMap === battle.map && respawn?.map !== battle.map) wake({ type: 'map', map: battle.map })

  try {
    advanceWorldTime(latest.id, recoverySeconds, 'respawn_recovery', partyIds)
  } catch (err) {
    noteFailure(err, 'worlds', 'Could not advance recovery time after waking at rest point')
  }
  evaluateWorldSimulation(worldId, 'wake_at_rest_point', { mapId: fallbackMap })
  if (battle.arena?.sourceBoardId && battle.arena.sourceNodeId) {
    void runLogicBoardLive({
      worldId,
      boardId: battle.arena.sourceBoardId,
      boardInputs: battle.arena.sourceInputs,
      triggererId: partyIds[0] || undefined,
      sourceId: `battle_defeat:${battle.id}`,
      signal: 'battle_defeat',
      resumeFrom: {
        nodeId: battle.arena.sourceNodeId,
        port: 'onDefeat',
        outputs: {
          floorOut: numberValue('int', [battle.arena.floor ?? 1]),
          xp: numberValue('int', [0]),
          gold: numberValue('int', [0])
        }
      }
    }).catch((err) => noteFailure(err, 'logicBoard', `Could not resume Defeat exec on "${battle.arena?.sourceBoardId}"`))
  }
  return saveInPlay(worldId, false)!
}

/**
 * Defeat Option 3: Revives fallen party members wounded, pushes party clear of hostile radius,
 * sets combatGrace, advances brief recovery time, and returns to Explore.
 */
export function retreatFromBattle(worldId: string): GameSave {
  const save = saveInPlay(worldId, true)
  if (!save?.battle) throw new ToolError('No battle to retreat from.')
  const battle = save.battle
  const cat = gameCatalog()

  const partyIds = save.party?.length
    ? save.party
    : battle.queue.filter((p) => p.side === 'party').map((p) => p.id)

  revivePartyMembers(worldId, partyIds, cat, (ent) => Math.min(0.25, recoveryRateOf(ent)))

  const latest = saveInPlay(worldId, true) ?? save
  const displaced = displacePartyFromHostiles(latest, battle)
  const recoverySeconds = 600
  saves.write({
    ...latest,
    stand: displaced,
    combatGrace: { until: latest.clock.time + recoverySeconds + 300, map: battle.map },
    battle: null
  })
  try {
    advanceWorldTime(latest.id, recoverySeconds, 'retreat_recovery', partyIds)
  } catch (err) {
    noteFailure(err, 'worlds', 'Could not advance recovery time after retreat')
  }
  evaluateWorldSimulation(worldId, 'battle_retreat', { mapId: battle.map })
  return saveInPlay(worldId, false)!
}

/**
 * Defeat Option 4: Revives fallen party members to 1 HP (wounded, not dead-locked),
 * clears battle with combatGrace, and returns a structured defeat summary for the DM Conversation.
 */
export function acceptBattleDefeat(worldId: string): { save: GameSave; defeatSummary: string } {
  const save = saveInPlay(worldId, true)
  if (!save?.battle) throw new ToolError('No battle to resolve.')
  const battle = save.battle
  const cat = gameCatalog()

  const partyIds = save.party?.length
    ? save.party
    : battle.queue.filter((p) => p.side === 'party').map((p) => p.id)

  revivePartyMembers(worldId, partyIds, cat, () => 0.01)

  const enemyNames = battle.queue
    .filter((p) => p.side === 'hostile')
    .map((p) => {
      const resolved = findSheet(p.id, worldId)
      return resolved ? getSheet(resolved).title : p.id
    })

  const latest = saveInPlay(worldId, true) ?? save
  saves.write({
    ...latest,
    combatGrace: { until: latest.clock.time + 300, map: battle.map },
    battle: null
  })
  evaluateWorldSimulation(worldId, 'battle_defeat_accepted', { mapId: battle.map, skipSpawners: true })
  if (battle.arena?.sourceBoardId && battle.arena.sourceNodeId) {
    void runLogicBoardLive({
      worldId,
      boardId: battle.arena.sourceBoardId,
      boardInputs: battle.arena.sourceInputs,
      triggererId: partyIds[0] || undefined,
      sourceId: `battle_defeat:${battle.id}`,
      signal: 'battle_defeat',
      resumeFrom: {
        nodeId: battle.arena.sourceNodeId,
        port: 'onDefeat',
        outputs: {
          floorOut: numberValue('int', [battle.arena.floor ?? 1]),
          xp: numberValue('int', [0]),
          gold: numberValue('int', [0])
        }
      }
    }).catch((err) => noteFailure(err, 'logicBoard', `Could not resume Defeat exec on "${battle.arena?.sourceBoardId}"`))
  }

  const where = battle.placeName ? ` at ${battle.placeName}` : ''
  const foes = enemyNames.length ? enemyNames.join(', ') : 'their foes'
  const defeatSummary = `[DEFEAT OUTCOME] The party was defeated in combat${where} after ${battle.round} round(s) against ${foes}. All fallen party members are alive at 1 HP (wounded/overwhelmed). Continue the narrative from this defeat — what happens to the party now?`

  return { save: saveInPlay(worldId, false)!, defeatSummary }
}

/** Clears completed battle state from GameSave and marks the fallen dead where they lie. */
export function endBattle(worldId: string): GameSave {
  const save = saveInPlay(worldId, true)
  if (!save) throw new ToolError('This world has no save in play.')
  const battle = save.battle
  if (!battle) return save
  const cat = gameCatalog()

  const nextNpcs = { ...save.npcs }
  let npcsChanged = false

  for (const p of battle.queue) {
    if (save.party?.includes(p.id) || p.side === 'party') continue
    const npcRef = splitNpcRef(p.id)
    if (!npcRef) continue
    const found = npcs.find(npcRef.id, worldId, 'play')
    if (!found?.game) continue
    if (!GameEntity.fromRecord(found.game, cat).comp(Body)?.isDead) continue

    const prev = nextNpcs[npcRef.id]
    nextNpcs[npcRef.id] = { ...(prev ?? {}), dead: true, diedAt: prev?.diedAt ?? save.clock.time }
    npcsChanged = true
  }

  const written = saves.write({ ...save, npcs: nextNpcs, battle: null })
  if (npcsChanged) npcs.emit('changed', worldId)
  return written
}
