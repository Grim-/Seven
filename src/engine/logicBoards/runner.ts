import { effectTargetKey, thingRefOf } from '@shared/effects'
import { dayPartsOf, dayPhaseFromSeconds, GameEntity, pieceNames, test as testCondition } from '@shared/game/core'
import { explainOne, makeConditionContext } from '@shared/game/rules/conditions'
import { Body, Progression } from '@shared/game/components'
import type { DestinationRecord } from '@shared/game/crossing'
import { FACTION_STANCES } from '@shared/game/factions'
import { weatherAt, type WeatherSpot } from '@shared/game/mapWeather'
import { partyMembers } from '@shared/game/save'
import type { BattleArenaConfig, BattleSpectator, BattleSpectatorSeat } from '@shared/game/state/battle'
import type { LogicActionResult, LogicRuntimeServices } from '@shared/extensions/logicBoards/nodes'
import { runLogicBoard, type LogicEvalResult } from '@shared/game/logicBoards/evaluate'
import { storyboardToLogicGraphDoc } from '@shared/game/logicBoards/graphDoc'
import { propertyOverridesToGraphInputs, type GraphValue } from '@shared/graphTypes'
import type { Storyboard } from '@shared/game/storyboards'
import { readMapRef, writeMapRef, type MapRef } from '@shared/mapGen/mapRef'
import { mapSpaces } from '@shared/mapLayers/completeMap'
import type { MapData } from '@shared/maps'
import { errorReport } from '@shared/problems'
import type { WorldMutation } from '@shared/game/mutations'
import { sourcedEffectId } from '@shared/visualEffects/sources'
import { almanacs } from '../almanac/store'
import { applyMapGraph } from '../mapGraphs/applyGraph'
import { mapIdOf } from '../mapGraphs/host'
import { runMapGraph } from '../mapGraphs/run'
import { noteFailure, report } from '../util/report'
import { applyFlag } from '../effects/acts/flag'
import { thingSpot } from '../effects/placed'
import { runEffects } from '../effects/run'
import { summon } from '../worlds/blueprints'
import { toPlay } from '../worlds/playScreen'
import { payFrom } from './pay'
import { sendSignal, signalStep } from './signals'
import { tagsOfThing } from './tagReaders'
import { BoardThings } from './things'
import { applyWorldMutations } from '../worlds/mutations'
import { startBattle } from '../worlds/battle'
import { crossTo } from '../worlds/crossing'
import { defaultCharacterGameRecord } from '../worlds/defaultGame'
import { npcs } from '../worlds/npcs'
import { saveInPlay } from '../worlds/playLayer'
import { saves } from '../worlds/saves'
import { WorldError, worlds } from '../worlds/store'
import { advanceWorldTime, findClock } from '../worlds/time'
import { factions } from '../factions/store'
import { rollStoryScrollCheck, storyboards } from '../worlds/storyboards'
import { findSheet, getSheet, setGame } from '../library/sheets'
import { gameCatalog } from '../../modules/game/characters'

/** How deep boards may call each other in one run. */
const MAX_NESTED_BOARDS = 4

const NO_SAVE = 'Nothing changed: this World has no save in play.'

/** Something on a map, picked as `<map>:<id>` or given by its id alone. */
const placedPick = (raw: string): { map: string; id: string } => {
  const at = raw.indexOf(':')
  return at > 0 ? { map: raw.slice(0, at), id: raw.slice(at + 1) } : { map: '', id: raw }
}

export interface RunLogicBoardLiveRequest {
  worldId: string
  boardId: string
  /** Optional inline board override (e.g. unsaved canvas edits from the editor). */
  board?: Storyboard | null
  triggererId?: string
  /** The one id (`thingIdOf`) of what ran it, or a name of what did when that is no thing in play. */
  sourceId?: string
  /** Where it happened, in map pixels; left out, where the source or else the triggerer is. */
  position?: [number, number]
  activeMapRef?: string
  signal?: string
  /** The text the signal came with. */
  payload?: string
  /** What set this off, one thing after another, so boards and signals cannot set each other off for ever. */
  linkPath?: readonly string[]
  seed?: number
  /** Stored overrides for the board's exposed `GraphProperty` fields (by property id). */
  propertyOverrides?: Record<string, unknown>
  /** What the board that calls this one gives it: its exposed properties, by id. */
  boardInputs?: Record<string, GraphValue>
  /** Internal recursion guard for nested `call_logic_board` nodes. */
  depth?: number
  /** Optional async continuation: resume firing from a specific node's exec output port (e.g. `onVictory` / `onDefeat`). */
  resumeFrom?: {
    nodeId: string
    port: string
    outputs?: Record<string, GraphValue>
  }
}

export interface RunLogicBoardLiveResult extends LogicEvalResult {
  appliedLog: string[]
}

/**
 * Executes a typed Logic Board live against the real Engine stores (World Save, Active Map,
 * Weather/Atmosphere, Map Generator graphs, Factions, Clock, Almanac, Flags, and Entities).
 */
export async function runLogicBoardLive(req: RunLogicBoardLiveRequest): Promise<RunLogicBoardLiveResult> {
  const worldId = req.worldId.trim()
  const board = req.board ?? storyboards.get(worldId, req.boardId) ?? storyboards.get('', req.boardId)
  if (!board) {
    throw new Error(`Logic Board "${req.boardId}" was not found.`)
  }

  const hasWorld = Boolean(worldId && worlds.exists(worldId))
  const saveId = hasWorld ? saveInPlay(worldId, true)?.id : undefined
  /** The save as it is now: every step may change it. */
  const saveNow = () => (saveId ? saves.read(saveId) : null)
  const party = saveNow()
  const partyIds = party ? partyMembers(party) : []
  const playerId = partyIds[0] || (hasWorld ? worlds.meta(worldId).player || '' : '')
  const triggererId = req.triggererId?.trim() || playerId || 'actor'
  const sourceId = req.sourceId ?? 'user_manual_run'
  const linkPath = req.linkPath ?? (req.signal ? [signalStep(req.signal)] : [])
  const things = new BoardThings(worldId)
  const dayPhaseOfSave = (): string => {
    const save = saveNow()
    const clock = save ? findClock(save) : null
    if (!save || !clock) throw new WorldError('This world has no clock, so it has no part of day.')
    return dayPhaseFromSeconds(save.clock.time, dayPartsOf(clock))
  }
  const mainMap = hasWorld ? worlds.mainMap(worldId) : null
  // Never the player's map: a board that wants that takes it from the player.
  const activeMapRef = req.activeMapRef?.trim() || (mainMap ? writeMapRef({ kind: 'world', world: worldId, map: mainMap }) : '@active')
  /** The map a node names; the board's own when it names none (or names `@active`). */
  const mapNamed = (refStr: string) => readMapRef(refStr) ?? readMapRef(activeMapRef)

  const appliedLog: string[] = []

  /** What came of a step, kept in the run's log. */
  const said = (ok: boolean, summary: string): LogicActionResult => {
    appliedLog.push(summary)
    return { ok, summary }
  }

  /** Does a step and says what it did; what cannot be done is said too, and the board goes on. */
  const attempt = (work: () => string): LogicActionResult => {
    try {
      return said(true, work())
    } catch (err) {
      return said(false, errorReport(err).message)
    }
  }

  const mutate = (mutations: WorldMutation[]): LogicActionResult => {
    if (!saveId) return said(false, NO_SAVE)
    const res = applyWorldMutations(worldId, mutations, { actorSheet: triggererId || null })
    appliedLog.push(...res.log)
    return { ok: res.applied === mutations.length, summary: res.log.join('; ') || 'Nothing changed.' }
  }

  /** Something an open Play View shows; nothing to show it in without a World. */
  const show: typeof toPlay = (event, payload) => {
    if (!hasWorld) throw new WorldError('There is no World to show this in.')
    toPlay(event, payload)
  }

  /** Sends someone somewhere. Not being let through is an answer the board goes on from, not a failure of the board. */
  const send = (who: string, to: DestinationRecord): LogicActionResult => {
    if (!saveId) return said(false, NO_SAVE)
    try {
      const went = crossTo(worldId, { who: [who], to, by: board.title || 'Logic Board' }, { show: true })
      if (went.state === 'held') return said(true, `${who} waits to be let through`)
      appliedLog.push(...went.outcome.lines)
      return said(true, `Sent ${who} to ${went.to}`)
    } catch (err) {
      if (!(err instanceof WorldError)) throw err
      return said(false, `${who} did not go: ${err.message}`)
    }
  }

  const resolveMapId = (refStr: string): string => {
    const named = mapNamed(refStr)
    return (named && mapIdOf(named)) ?? ''
  }

  /**
   * The map layer a node names on a map: the one given, else the one its map reference names, else the map's only one,
   * else `fallback`; refused when none of the map's map layers fits.
   */
  const layerOn = (map: MapData, refStr: string, layer: string, fallback: string | null = null): string => {
    const spaces = mapSpaces(map)
    const named = layer || mapNamed(refStr)?.inside || (spaces.length === 1 ? spaces[0].id : fallback) || ''
    if (!spaces.some((s) => s.id === named)) throw new WorldError(named ? `${map.name} has no map layer "${named}".` : `${map.name} has more than one map layer: name the map layer.`)
    return named
  }

  /** The map of this World a reference names, and the map layer when it names a map inside it; refused when this World has no such map. */
  const spotOf = (ref: MapRef | null): WeatherSpot => {
    const map = (ref && mapIdOf(ref)) ?? ''
    const use = hasWorld && ref?.kind !== 'blueprint' && !(ref?.kind === 'world' && ref.world !== worldId) ? worlds.outlineUse(worldId, map) : null
    if (!use) throw new WorldError(`There is no map "${map}" in this World.`)
    if (ref?.inside && !mapSpaces(use.instance).some((s) => s.id === ref.inside)) throw new WorldError(`${use.instance.name} has no map layer "${ref.inside}".`)
    return { map, layer: ref?.inside }
  }

  /** Changes the weather one map has of its own. */
  const weatherOn = (ref: MapRef | null, change: Omit<Extract<WorldMutation, { kind: 'set_atmosphere' }>, 'kind' | 'mapId' | 'mapLayer'>): LogicActionResult => {
    if (!saveId) return said(false, NO_SAVE)
    try {
      const { map, layer } = spotOf(ref)
      return mutate([{ kind: 'set_atmosphere', mapId: map, ...(layer ? { mapLayer: layer } : {}), ...change }])
    } catch (err) {
      return said(false, errorReport(err).message)
    }
  }

  const services: LogicRuntimeServices = {
    getPlayer: () => ({ kind: 'entity', id: playerId, name: playerId || 'Player' }),
    getParty: () => ({ kind: 'entityList', ids: [...partyIds] }),
    getEntitiesInRadius: (mapRef, layer, center, radius) => {
      if (hasWorld) {
        const mapId = resolveMapId(mapRef)
        const use = worlds.outlineUse(worldId, mapId)
        if (use && Object.keys(use.stand).length > 0) {
          const space = layerOn(use.instance, mapRef, layer)
          const tw = use.instance.tile.w
          const th = use.instance.tile.h
          const cx = center[0] * tw
          const cy = center[1] * th
          const maxDistSq = (radius * tw) ** 2
          const hits = Object.entries(use.stand)
            .filter(([, s]) => s.layer === space && (s.at.x - cx) ** 2 + (s.at.y - cy) ** 2 <= maxDistSq)
            .map(([id]) => id)
          return { kind: 'entityList', ids: hits }
        }
      }
      return { kind: 'entityList', ids: [] }
    },
    getEntityInfo: (id) => things.info(id),
    hasComponent: (id, comp) => Boolean(things.find(id)?.toRecord().comps.some((c) => c.type.toLowerCase() === comp.toLowerCase())),
    hasItem: (id, { item, tag, equipped, count }) => testCondition({ type: 'hasItem', id: item, tag, equipped, count }, makeConditionContext(things.get(id))),
    testCondition: (def, target) => {
      try {
        const self = target ? things.playing(target) : new GameEntity('world', { kind: 'world', id: worldId }, 'World', gameCatalog())
        const ctx = makeConditionContext(self, { flags: saveNow()?.flags, scope: things.scopeOf(target), seed: `${req.boardId}:${def.type}` })
        return { ok: true, passed: testCondition(def, ctx), summary: explainOne(def) }
      } catch (err) {
        return { ok: false, passed: false, summary: errorReport(err).message }
      }
    },
    tagsOf: (thing) => tagsOfThing(thing, { worldId }),
    getStat: (id, stat) => {
      const thing = things.get(id)
      const value = thing.stat(stat)
      if (value === null) throw new WorldError(`${things.nameOf(id) ?? thing.name} has no stat "${stat}".`)
      return value
    },
    getFlag: (key, of) => {
      if (!of) return saveNow()?.flags?.[key]
      things.get(of)
      return saveNow()?.thingFlags[effectTargetKey(thingRefOf(of)) ?? '']?.[key]
    },
    setFlag: (key, value, of) => {
      if (of) {
        return attempt(() => {
          things.get(of)
          if (!applyFlag(worldId, 'own', effectTargetKey(thingRefOf(of)), key, value ?? '')) throw new WorldError(NO_SAVE)
          return `${value === undefined ? `Cleared "${key}"` : `Set "${key}" = ${String(value)}`} on ${things.nameOf(of) ?? of}`
        })
      }
      return mutate([value === undefined ? { kind: 'clear_flag', flag: key } : { kind: 'set_flag', flag: key, value }])
    },
    getFactionStanding: (factionId) => {
      if (!factionId) throw new WorldError('No faction is chosen.')
      const faction = factions.find(factionId, worldId, 'play')
      if (!faction) throw new WorldError(`There is no faction "${factionId}" in this world.`)
      if (faction.power === undefined) throw new WorldError(`${faction.name} has no Power set.`)
      return { power: faction.power, stance: faction.defaultStance }
    },
    getWorldTime: (map) => ({
      dayPhase: dayPhaseOfSave(),
      weather: weatherAt(saveNow(), mainMap ? spotOf(mapNamed(map)) : null),
      minutes: Math.floor((saveNow()?.clock.time ?? 0) / 60)
    }),
    clockMinutes: () => {
      const save = saveNow()
      return save && findClock(save) ? save.clock.time / 60 : null
    },
    roundSeconds: () => {
      const save = saveNow()
      const clock = (save && findClock(save)) ?? gameCatalog().times()[0]
      if (!clock) throw new WorldError('There is no clock to say how long a round lasts.')
      return clock.roundSeconds
    },
    runPieces: ({ defs, target, user, hears, diceSeed }) => {
      try {
        for (const id of [target, user]) if (id) things.playing(id)
        const outcome = runEffects({
          defs: [...defs],
          hears,
          ...(diceSeed ? { diceSeed } : {}),
          world: worldId || null,
          target: target ? thingRefOf(target) : null,
          user: user ? thingRefOf(user) : null,
          linkPath: [...linkPath],
          ...(things.isCharacter(triggererId) ? { actorSheet: triggererId } : {})
        })
        if (outcome.view.length) toPlay('play.view', { worldId, title: board.title || 'Logic Board', view: outcome.view })
        const lines = [...outcome.results.map((r) => r.line), ...outcome.lines].filter(Boolean)
        return { ...said(true, lines.join(' ') || pieceNames(defs)), heard: outcome.heard ?? [], results: outcome.results }
      } catch (err) {
        return { ...said(false, errorReport(err).message), heard: [], results: [] }
      }
    },
    pay: (targetId, price) => {
      try {
        things.playing(targetId)
        const { paid, summary } = payFrom(worldId, targetId, price)
        return { ...said(true, summary), paid }
      } catch (err) {
        return { ...said(false, errorReport(err).message), paid: false }
      }
    },
    moveEntity: (targetId, mapRef, layer, pos) => {
      const use = hasWorld ? worlds.outlineUse(worldId, resolveMapId(mapRef)) : null
      if (!use) return said(false, `${targetId} did not go: there is no map "${mapRef}" in this World.`)
      const { tile } = use.instance
      const space = layerOn(use.instance, mapRef, layer, use.stand[targetId]?.layer ?? null)
      return send(targetId, { type: 'spot', point: { map: use.map, layer: space, at: { x: Math.round(pos[0] * tile.w), y: Math.round(pos[1] * tile.h) } } })
    },
    sendTo: send,
    startArenaBattle: (args) => {
      const save = saveNow()
      if (!save) {
        const msg = 'Cannot start Arena Battle without an active world save.'
        appliedLog.push(msg)
        return { ok: false, summary: msg }
      }
      const mapId = resolveMapId(activeMapRef)
      if (!mapId) {
        const msg = 'No active map available to launch Arena Battle.'
        appliedLog.push(msg)
        return { ok: false, summary: msg }
      }
      const initiatorId = playerId || triggererId
      if (!initiatorId) {
        const msg = 'No player character available to enter the Arena.'
        appliedLog.push(msg)
        return { ok: false, summary: msg }
      }
      // Challengers come into the map layer the player stands in.
      const layer = save.stand[mapId]?.[initiatorId]?.layer
      if (!layer) {
        const msg = 'The player is not standing on the active map.'
        appliedLog.push(msg)
        return { ok: false, summary: msg }
      }
      const floor = Math.max(1, Math.round(args.floor ?? 1))
      const isBossFloor = floor % 10 === 0
      const count = isBossFloor ? 1 : Math.max(1, Math.min(6, Math.round(args.count || 1)))
      const arenaPool = [
        'builtin:arena:colosseum',
        'builtin:arena:lava-crucible',
        'builtin:arena:frost-ring',
        'builtin:arena:sky-spire'
      ]
      const arenaNames: Record<string, string> = {
        'builtin:arena:colosseum': 'Colosseum Pit',
        'builtin:arena:lava-crucible': 'Molten Crucible',
        'builtin:arena:frost-ring': 'Frost Ring',
        'builtin:arena:sky-spire': 'Sky Spire Terrace'
      }
      const recipeId = args.arenaRecipe?.trim() || arenaPool[(floor - 1) % arenaPool.length]
      const seed = args.seed && args.seed > 0 ? args.seed : floor * 7919 + 1337
      const cat = gameCatalog()

      const spawnedIds: string[] = args.enemies?.filter(Boolean) ?? []
      const tierNames = ['Pit Brawler', 'Iron Duelist', 'Cinder Blade', 'Frost Lancer', 'Spire Vanguard', 'Ascendant Knight']
      const bossNames = ['Krag the Breaker', 'Vespera of Ash', 'Glacius the Unbroken', 'Aurelius Sky-Rend', 'Sovereign of the Spire']

      if (spawnedIds.length === 0) {
        for (let i = 0; i < count; i++) {
          const baseName = args.creatureId?.trim()
            ? args.creatureId.trim().replace(/[_-]+/g, ' ')
            : isBossFloor
              ? `Champion ${bossNames[(Math.floor(floor / 10) - 1) % bossNames.length]}`
              : `${tierNames[(floor + i) % tierNames.length]}${count > 1 ? ` ${i + 1}` : ''}`
          const rec = defaultCharacterGameRecord(baseName)
          if (!rec) continue
          const ent = GameEntity.fromRecord(rec, cat)
          const hp = ent.comp(Body)
          const targetHp = Math.round((16 + floor * 5) * (isBossFloor ? 1.85 : 1))
          if (hp) {
            hp.set(targetHp)
          }
          const prog = ent.comp(Progression)
          if (prog) prog.setLevel(Math.max(1, Math.min(20, Math.ceil(floor / 5))), 'arena_floor')
          const stats = ent.comp(Body)
          if (stats) {
            const bonus = Math.min(10, Math.floor(floor / 8))
            if (bonus > 0) {
              stats.setBase('strength', (stats.baseValue('strength') || 10) + bonus)
              stats.setBase('dexterity', (stats.baseValue('dexterity') || 10) + Math.floor(bonus / 2))
              stats.setBase('constitution', (stats.baseValue('constitution') || 10) + bonus)
            }
          }
          const spawned = npcs.spawnEntityInSave(
            worldId,
            mapId,
            ent.toRecord(),
            'arena_challengers',
            { layer, at: { x: 420 + i * 36, y: 260 + (i % 2) * 32 } },
            { disposition: 'hostile' }
          )
          spawnedIds.push(spawned.actorId)
        }
      }

      // Seat up to 6 friendly/neutral World NPCs as live perimeter spectators
      const seats: BattleSpectatorSeat[] = ['north', 'north', 'west', 'east', 'north', 'south']
      const worldSpecs = npcs
        .list(worldId, 'play')
        .filter((n) => n.disposition !== 'hostile' && !spawnedIds.includes(`npc:${worldId}:${n.id}`))
        .slice(0, 6)
        .map<BattleSpectator>((n, idx) => ({
          id: n.id,
          name: n.title,
          image: n.image ?? null,
          seat: seats[idx % seats.length],
          faction: n.faction || null
        }))

      const arena: BattleArenaConfig = {
        recipeId,
        seed,
        floor,
        title: args.title?.trim() || (isBossFloor ? `BOSS · ${arenaNames[recipeId] ?? 'Trial Arena'}` : arenaNames[recipeId] ?? 'Trial Arena'),
        ...(worldSpecs.length ? { spectators: worldSpecs } : {}),
        sourceBoardId: board.id,
        sourceNodeId: args.nodeId,
        ...(req.boardInputs && Object.keys(req.boardInputs).length ? { sourceInputs: req.boardInputs } : {})
      }

      try {
        startBattle({
          world: worldId,
          map: mapId,
          initiatorId,
          targetIds: spawnedIds,
          arena
        })
        const msg = `Launched Floor ${floor} Arena Battle (${arena.title}) against ${count} challenger(s).`
        appliedLog.push(msg)
        return { ok: true, summary: msg }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err)
        noteFailure(err, 'logicBoard', `Could not launch Arena Battle on Floor ${floor}`)
        appliedLog.push(msg)
        return { ok: false, summary: msg }
      }
    },
    runMapGraph: async ({ targetMap, layer, graphId, weatherOverride, seed, inputs }) => {
      const named = mapNamed(targetMap)
      // A map layer named on the node is the one generated into; else the reference's own, else the map's only one.
      const target = named && layer ? { ...named, inside: layer } : named
      if (!graphId) {
        return { ok: false, summary: 'Run Map Graph skipped: no Map Graph selected' }
      }
      const weather = weatherOverride ? weatherOn(target, { weather: weatherOverride }) : null
      /** What came of the map, with the weather it was to have when that could not be set. */
      const ran = (summary: string) => (weather?.ok === false ? { ok: false, summary: `${said(true, summary).summary} The weather was not set: ${weather.summary}` } : said(true, summary))
      const opts = {
        ...(seed !== undefined && seed !== 0 ? { seed } : {}),
        ...(inputs ? { inputs } : {})
      }
      try {
        if (target) {
          const applied = await applyMapGraph(graphId, target, opts)
          return ran(`Map mutated by "${applied.graph}": ${applied.map}`)
        }
        const run = await runMapGraph(graphId, opts)
        return run.source ? ran(`Ran Map Graph "${run.graph.name}"`) : said(false, `Map Graph "${run.graph.name}" produced no Map output`)
      } catch (err) {
        noteFailure(err, 'logicBoard', `Could not run Map Graph "${graphId}"`)
        return said(false, `Could not run Map Graph "${graphId}": ${errorReport(err).message}`)
      }
    },
    setMapWeather: ({ targetMap, wholeWorld, weather, mood, intensity, vfxPrefab }) => {
      const change = {
        weather: weather || 'clear',
        ...(mood ? { moodPreset: mood as never } : {}),
        moodStrength: intensity,
        ...(vfxPrefab
          ? {
              effects: [{ id: vfxPrefab.startsWith('vfx:') ? vfxPrefab : sourcedEffectId('vfx', vfxPrefab), intensity }],
              effectsMode: 'merge' as const
            }
          : {})
      }
      return wholeWorld ? mutate([{ kind: 'set_atmosphere', ...change }]) : weatherOn(mapNamed(targetMap), change)
    },
    followWorldWeather: (targetMap) => weatherOn(mapNamed(targetMap), { followWorld: true, weather: 'clear' }),
    toggleMapLayer: (targetMap, layer, visible) => {
      const picked = placedPick(layer)
      const mapId = picked.map || resolveMapId(targetMap)
      const map = hasWorld ? worlds.outlineUse(worldId, mapId)?.instance : undefined
      if (!map?.layers.some((l) => l.id === picked.id)) return said(false, `There is no layer "${picked.id}" on ${map?.name ?? `map "${mapId || targetMap}"`}.`)
      return mutate([{ kind: 'toggle_map_layer', mapId, layerId: picked.id, visible }])
    },
    controlSpawner: (targetMap, spawner, mode) => {
      if (!saveId) return said(false, NO_SAVE)
      const picked = placedPick(spawner)
      const at = `${picked.map || resolveMapId(targetMap)}:${picked.id}`
      return services.runPieces({ defs: [{ type: 'world.controlSpawner', spawner: at, mode }], target: '', user: '', hears: [], fails: [] })
    },
    spawnEntity: ({ map, position, creature, count, faction }) => {
      const ids: string[] = []
      const came = attempt(() => {
        const use = hasWorld ? worlds.outlineUse(worldId, resolveMapId(map)) : null
        if (!saveId || !use) throw new WorldError(use ? NO_SAVE : `There is no map "${map}" to spawn on.`)
        const here = [sourceId, triggererId].map((id) => thingSpot(worldId, id)).find((spot) => spot?.map === use.map)
        const layer = layerOn(use.instance, map, '', here?.layer ?? null)
        const { tile } = use.instance
        const across = Math.ceil(Math.sqrt(count))
        for (let i = 0; i < count; i++) {
          const at = { x: Math.round((position[0] + (i % across)) * tile.w), y: Math.round((position[1] + Math.floor(i / across)) * tile.h) }
          ids.push(summon(worldId, creature, faction, { map: use.map, layer, at }))
        }
        return `Spawned ${count}x ${things.nameOf(ids[0]) ?? creature} on ${use.instance.name}`
      })
      return { ...came, ids }
    },
    factionShift: (factionId, powerDelta, stance, notice) => {
      if (!saveId) return said(false, NO_SAVE)
      const faction = factions.find(factionId, worldId, 'play')
      if (!faction) return said(false, `There is no faction "${factionId}" in this World.`)
      const wanted = FACTION_STANCES.find((s) => s === stance)
      if (stance && !wanted) return said(false, `"${stance}" is no stance a faction can have.`)
      const powerless = Boolean(powerDelta) && faction.power === undefined
      const did: string[] = []
      if (powerDelta && !powerless) did.push(mutate([{ kind: 'shift_faction', factionId: faction.id, powerDelta }]).summary)
      if (wanted) {
        factions.updateInSave(worldId, faction.id, { defaultStance: wanted })
        did.push(said(true, `${faction.name} is ${wanted} to everyone it has no other feelings for`).summary)
      }
      if (notice) {
        worlds.post(worldId, faction.name, 'ALL', notice)
        did.push(said(true, `${faction.name} posted a notice: ${notice}`).summary)
      }
      if (powerless) did.push(said(false, `${faction.name} has no Power set to change.`).summary)
      return { ok: !powerless, summary: did.join('; ') || `Nothing to change on ${faction.name}` }
    },
    advanceClock: (minutes) =>
      attempt(() => {
        if (!saveId) throw new WorldError(NO_SAVE)
        advanceWorldTime(saveId, minutes * 60, board.title || 'Logic Board', partyIds)
        return `Advanced the World's clock by ${minutes} minutes`
      }),
    logAlmanac: (text) =>
      attempt(() => {
        if (!text) throw new WorldError('Nothing was written: Entry Text is empty.')
        const kept = saveNow()?.almanacId
        const almanac = hasWorld ? ((kept ? almanacs.find(kept) : undefined) ?? almanacs.list().find((a) => a.worldId === worldId)) : undefined
        if (!almanac) throw new WorldError('Nothing was written: this World has no Almanac.')
        almanacs.recordEntry(almanac.id, { kind: 'world', title: board.title || 'World Event', summary: text })
        return `Recorded in Almanac "${almanac.title}": ${text}`
      }),
    playVfx: (targetMap, pos, prefab, intensity) =>
      attempt(() => {
        const map = resolveMapId(targetMap || activeMapRef)
        const at = hasWorld ? things.toPixels(map, pos) : null
        if (!prefab) throw new WorldError('Nothing was played: no effect is picked.')
        if (!at) throw new WorldError(`Nothing was played: there is no map "${targetMap}" in this World.`)
        show('play.vfx', { worldId, map, position: [at.x, at.y], prefabId: prefab, intensity: Number.isFinite(intensity) ? intensity : 1 })
        return `Played VFX "${prefab}" (x${intensity}) at (${pos[0]}, ${pos[1]})`
      }),
    emitSignal: async (signal, payload) => {
      if (!hasWorld) return said(false, `Signal "${signal}" was not sent: there is no World to hear it.`)
      const { ok, summary, log } = await sendSignal({ worldId, triggererId, sourceId, position: req.position, activeMapRef, signal, payload, linkPath })
      const came = said(ok, summary)
      appliedLog.push(...log)
      return came
    },
    callLogicBoard: async (boardId, inputs) => {
      const depth = req.depth ?? 0
      if (depth >= MAX_NESTED_BOARDS) return said(false, `Logic Board "${boardId}" was not called: boards are already calling each other ${MAX_NESTED_BOARDS} deep.`)
      try {
        const nested = await runLogicBoardLive({
          ...req,
          boardId,
          board: null,
          boardInputs: inputs,
          // A called board starts at its beginning, even when this one was picked up after a battle.
          resumeFrom: undefined,
          depth: depth + 1
        })
        appliedLog.push(...nested.appliedLog)
        return said(true, `Called Logic Board "${boardId}"`)
      } catch (err) {
        noteFailure(err, 'logicBoard', `Could not call nested Logic Board "${boardId}"`)
        return said(false, `Could not call Logic Board "${boardId}": ${errorReport(err).message}`)
      }
    },
    invokeStoryboard: (storyboardId) =>
      attempt(() => {
        const story = storyboards.get(worldId, storyboardId) ?? storyboards.get('', storyboardId)
        if (!story) throw new WorldError(`There is no Storyboard "${storyboardId}".`)
        show('play.storyboard', { worldId, storyboardId })
        return `Invoked Storyboard "${story.title}"`
      }),
    openShop: ({ title, shopKey, tableId, buyRate, sellRate }) =>
      attempt(() => {
        show('play.shop', { worldId, title, shopKey, tableId, buyRate, sellRate })
        return `Opened Shop "${title}"`
      }),
    openRest: ({ title, mode, fullRestore }) =>
      attempt(() => {
        show('play.rest', { worldId, title, mode })
        for (const id of fullRestore ? partyIds : []) {
          const resolved = findSheet(id, worldId)
          const sheet = resolved ? getSheet(resolved) : null
          if (!sheet?.game) continue
          const ent = GameEntity.fromRecord(sheet.game, gameCatalog())
          const hp = ent.comp(Body)
          if (hp) hp.set(hp.max())
          setGame(sheet.id, ent.toRecord())
        }
        return `Opened ${mode} Rest "${title}"${fullRestore ? ' (party restored)' : ''}`
      }),
    skillCheck: (targetId, checkId, dc) => {
      const cannot = (problem: string) => ({ passed: false, total: 0, summary: problem, problem })
      if (!gameCatalog().check(checkId)) return cannot(`Skill Check: there is no check "${checkId}".`)
      const sheet = findSheet(targetId, worldId || undefined)
      if (!sheet || !getSheet(sheet).game) return cannot(`Skill Check: "${targetId}" has no game data to roll with.`)
      const { passed, total, roll, bonus, label } = rollStoryScrollCheck({ world: worldId, actorSheet: targetId, checkId, dc })
      const msg = `${targetId} rolled ${label} ${total} (${roll}${bonus ? `${bonus > 0 ? '+' : ''}${bonus}` : ''}) against ${dc} → ${passed ? 'Pass' : 'Fail'}`
      appliedLog.push(msg)
      return { passed, total, summary: msg }
    }
  }

  /** The tile of the board's map this happened on: where the caller says, else where what set it off is when that is on it. */
  const boardMap = resolveMapId(activeMapRef)
  const happenedAt =
    (req.position && things.toTiles(boardMap, { x: req.position[0], y: req.position[1] })) ??
    things.tileOn(boardMap, sourceId) ??
    things.tileOn(boardMap, triggererId) ?? [0, 0]

  const doc = storyboardToLogicGraphDoc(board)
  const overrideInputs = propertyOverridesToGraphInputs(doc.properties, req.propertyOverrides)
  const mergedInputs =
    Object.keys(overrideInputs).length > 0 || req.boardInputs
      ? { ...overrideInputs, ...(req.boardInputs ?? {}) }
      : undefined
  const evalResult = await runLogicBoard(doc, {
    worldId,
    boardId: board.id,
    activeMapRef,
    triggererId,
    sourceId,
    position: happenedAt,
    signal: req.signal ?? '',
    payload: req.payload ?? '',
    seed: req.seed ?? Date.now(),
    boardInputs: mergedInputs,
    boards: (id) => storyboards.get(worldId, id) ?? storyboards.get('', id),
    services,
    log: appliedLog,
    ...(req.resumeFrom ? { resumeFrom: req.resumeFrom } : {})
  })

  if (evalResult.issues.length > 0) {
    report('warning', 'logicBoard', `Logic Board "${board.title || board.id}": ${evalResult.issues.map((i) => i.message).join(' · ')}`)
  }

  return {
    ...evalResult,
    appliedLog
  }
}
