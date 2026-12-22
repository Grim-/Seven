import { GameEntity } from '@shared/game/core'
import { Body, Progression } from '@shared/game/components'
import { Resource } from '@shared/game/components/Resource'
import type { BattleArenaConfig, BattleSpectator, BattleSpectatorSeat } from '@shared/game/state/battle'
import type { LogicRuntimeServices } from '@shared/extensions/logicBoards/nodes'
import { evaluateLogicBoard, type LogicEvalResult } from '@shared/game/logicBoards/evaluate'
import { storyboardToLogicGraphDoc } from '@shared/game/logicBoards/graphDoc'
import type { Storyboard } from '@shared/game/storyboards'
import { readMapRef, writeMapRef } from '@shared/mapGen/mapRef'
import type { WorldMutation } from '@shared/game/mutations'
import { sourcedEffectId } from '@shared/visualEffects/sources'
import { almanacs } from '../almanac/store'
import { applyMapGraph, runMapGraph } from '../mapGraphs/run'
import { noteFailure } from '../util/report'
import { tagsOfThing } from './tagReaders'
import { applyWorldMutations } from '../worlds/mutations'
import { startBattle } from '../worlds/battle'
import { defaultCharacterGameRecord } from '../worlds/defaultGame'
import { npcs } from '../worlds/npcs'
import { saveInPlay } from '../worlds/playLayer'
import { saves } from '../worlds/saves'
import { worlds } from '../worlds/store'
import { storyboards } from '../worlds/storyboards'
import { findSheet, getSheet, setGame } from '../library/sheets'
import { gameCatalog } from '../../modules/game/characters'

export interface RunLogicBoardLiveRequest {
  worldId: string
  boardId: string
  /** Optional inline board override (e.g. unsaved canvas edits from the editor). */
  board?: Storyboard | null
  triggererId?: string
  sourceId?: string
  position?: [number, number]
  activeMapRef?: string
  signal?: string
  seed?: number
  /** Internal recursion guard for nested `call_logic_board` nodes. */
  depth?: number
  /** Live VFX dispatcher wired by `src/engine/index.ts` to emit `play.vfx` to Play View. */
  onPlayVfx?: (ev: { worldId: string; mapRef: string; position: [number, number]; prefabId: string; intensity: number }) => void
  /** Live Storyboard launcher wired by `src/engine/index.ts` to emit `play.storyboard` to Play View. */
  onInvokeStoryboard?: (ev: { worldId: string; storyboardId: string }) => void
  /** Live Shop launcher wired by `src/engine/index.ts` to emit `play.shop` to Play View. */
  onOpenShop?: (ev: { worldId: string; title: string; shopKey: string; tableId: string; buyRate: number; sellRate: number }) => void
  /** Live Rest launcher wired by `src/engine/index.ts` to emit `play.rest` to Play View. */
  onOpenRest?: (ev: { worldId: string; title: string; mode: 'short' | 'long' }) => void
  /** Optional async continuation: resume firing from a specific node's exec output port (e.g. `onVictory` / `onDefeat`). */
  resumeFrom?: {
    nodeId: string
    port: string
    outputs?: Record<string, import('@shared/graphTypes').GraphValue>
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
  const save = hasWorld ? saveInPlay(worldId, true) : null
  const partyIds = save?.party?.length ? save.party : save ? Object.keys(save.characters) : []
  const playerId = partyIds[0] || (hasWorld ? worlds.meta(worldId).player || '' : '')
  const triggererId = req.triggererId?.trim() || playerId || 'actor'
  const activeMapRef =
    req.activeMapRef?.trim() ||
    (hasWorld ? writeMapRef({ kind: 'active', world: worldId }) : '@active')

  const appliedLog: string[] = []
  const asyncTasks: Promise<void>[] = []

  const mutate = (mutations: WorldMutation[], actorSheet?: string): string => {
    if (!hasWorld || !save) {
      const msg = `(No active world save) ${mutations.map((m) => m.kind).join(', ')}`
      appliedLog.push(msg)
      return msg
    }
    const res = applyWorldMutations(worldId, mutations, {
      actorSheet: actorSheet || triggererId || null
    })
    appliedLog.push(...res.log)
    return res.log.join('; ') || `Applied ${res.applied} mutation(s)`
  }

  const resolveMapId = (refStr: string): string => {
    const parsed = readMapRef(refStr)
    if (parsed?.kind === 'world' || parsed?.kind === 'blueprint') return parsed.map
    if (hasWorld) {
      const uses = worlds.mapUses(worldId)
      return uses[0]?.map || ''
    }
    return ''
  }

  const services: LogicRuntimeServices = {
    getPlayer: () => ({ kind: 'entity', id: playerId, name: playerId || 'Player' }),
    getParty: () => ({ kind: 'entityList', ids: [...partyIds] }),
    getEntitiesInRadius: (mapRef, center, radius) => {
      if (hasWorld) {
        const mapId = resolveMapId(mapRef)
        const use = worlds.mapUses(worldId).find((u) => u.map === mapId)
        if (use && Object.keys(use.stand).length > 0) {
          const tw = use.instance.tile?.w || 32
          const th = use.instance.tile?.h || 32
          const cx = center[0] * tw
          const cy = center[1] * th
          const maxDistSq = (radius * tw) ** 2
          const hits = Object.entries(use.stand)
            .filter(([, s]) => (s.at.x - cx) ** 2 + (s.at.y - cy) ** 2 <= maxDistSq)
            .map(([id]) => id)
          if (hits.length > 0) return { kind: 'entityList', ids: hits }
        }
      }
      return { kind: 'entityList', ids: partyIds.length ? [...partyIds] : [triggererId] }
    },
    getEntityInfo: (id) => {
      const resolved = id ? findSheet(id, worldId || undefined) : null
      const sheet = resolved ? getSheet(resolved) : null
      return {
        id,
        name: sheet?.title || id || 'Entity',
        position: req.position ?? [0, 0],
        hp: 30,
        maxHp: 30
      }
    },
    hasComponent: (id, comp) => {
      const resolved = id ? findSheet(id, worldId || undefined) : null
      const sheet = resolved ? getSheet(resolved) : null
      return Boolean(sheet?.game?.comps?.some((c) => c.type.toLowerCase() === comp.toLowerCase()))
    },
    hasItem: (id, itemId) => {
      const resolved = id ? findSheet(id, worldId || undefined) : null
      const sheet = resolved ? getSheet(resolved) : null
      return Boolean(sheet?.game?.comps?.some((c) => JSON.stringify(c.params ?? {}).includes(itemId)))
    },
    tagsOf: (thing) => tagsOfThing(thing, { worldId }),
    getStat: () => 12,
    getFlag: (key) => save?.flags?.[key],
    setFlag: (key, value) => {
      if (value === undefined) mutate([{ kind: 'clear_flag', flag: key }])
      else mutate([{ kind: 'set_flag', flag: key, value }])
    },
    getFactionStanding: () => ({ power: 10, stance: 'neutral' }),
    getWorldTime: () => ({
      dayPhase: 'day',
      weather: save?.atmosphere?.weather || 'clear',
      minutes: save?.clock?.time ?? 0
    }),
    dealDamage: (targetId, amount, damageType) => {
      const resolved = targetId ? findSheet(targetId, worldId || undefined) : null
      const sheet = resolved ? getSheet(resolved) : null
      if (sheet?.game) {
        const ent = GameEntity.fromRecord(sheet.game, gameCatalog())
        const hp = ent.comp(Resource)
        if (hp) {
          const delta = hp.change(-Math.abs(amount))
          setGame(sheet.id, ent.toRecord())
          const msg = `Dealt ${Math.abs(Math.round(delta))} ${damageType} damage to ${sheet.title} (${Math.round(hp.get())}/${Math.round(hp.max())} HP)`
          appliedLog.push(msg)
          return { dealt: Math.abs(delta), summary: msg }
        }
      }
      const msg = `Dealt ${amount} ${damageType} damage to ${targetId}`
      appliedLog.push(msg)
      return { dealt: amount, summary: msg }
    },
    heal: (targetId, amount) => {
      const resolved = targetId ? findSheet(targetId, worldId || undefined) : null
      const sheet = resolved ? getSheet(resolved) : null
      if (sheet?.game) {
        const ent = GameEntity.fromRecord(sheet.game, gameCatalog())
        const hp = ent.comp(Resource)
        if (hp) {
          const delta = hp.change(Math.abs(amount))
          setGame(sheet.id, ent.toRecord())
          const msg = `Healed ${sheet.title} for ${Math.round(delta)} HP (${Math.round(hp.get())}/${Math.round(hp.max())} HP)`
          appliedLog.push(msg)
          return { healed: delta, summary: msg }
        }
      }
      const msg = `Healed ${targetId} for ${amount} HP`
      appliedLog.push(msg)
      return { healed: amount, summary: msg }
    },
    modifyBuff: (targetId, buffId, action, stacks, rounds) => {
      const msg = `${action} buff "${buffId || 'status'}" (x${stacks}, ${rounds}r) on ${targetId}`
      appliedLog.push(msg)
      return msg
    },
    modifyInventory: (targetId, itemId, count, action) => {
      if (action === 'give' && itemId) {
        return mutate([{ kind: 'grant_item', itemId, quantity: count }], targetId)
      }
      const msg = `${action} ${count}x "${itemId}" (${targetId})`
      appliedLog.push(msg)
      return msg
    },
    rollLoot: (targetId, tableId) => {
      const msg = `Rolled loot table "${tableId || 'default'}" for ${targetId}`
      appliedLog.push(msg)
      return msg
    },
    moveEntity: (targetId, mapRef, pos) => {
      if (hasWorld && targetId) {
        const mapId = resolveMapId(mapRef)
        const use = worlds.mapUses(worldId).find((u) => u.map === mapId)
        if (use) {
          const tw = use.instance.tile?.w || 32
          const th = use.instance.tile?.h || 32
          const prev = use.stand[targetId] ?? { at: { x: 0, y: 0 }, actions: '', decisions: '' }
          worlds.saveMapUse(worldId, {
            ...use,
            stand: {
              ...use.stand,
              [targetId]: { ...prev, at: { x: Math.round(pos[0] * tw), y: Math.round(pos[1] * th) } }
            }
          })
          const msg = `Moved ${targetId} on ${mapId} to tile (${pos[0]}, ${pos[1]})`
          appliedLog.push(msg)
          return msg
        }
      }
      const msg = `Moved ${targetId} on ${mapRef} to (${pos[0]}, ${pos[1]})`
      appliedLog.push(msg)
      return msg
    },
    startCombat: (targetId, creatureId) => {
      const msg = `Started combat: ${targetId} vs ${creatureId || 'enemy'}`
      appliedLog.push(msg)
      return msg
    },
    startArenaBattle: (args) => {
      if (!hasWorld || !save) {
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
            { x: 420 + i * 36, y: 260 + (i % 2) * 32 },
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
        sourceNodeId: args.nodeId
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
    runMapGraph: ({ targetMap, graphId, weatherOverride, seed }) => {
      const target = readMapRef(targetMap) ?? (hasWorld ? { kind: 'active' as const, world: worldId } : null)
      if (!graphId) {
        return { ok: false, summary: 'Run Map Graph skipped: no Map Graph selected' }
      }
      if (weatherOverride && hasWorld && save) {
        mutate([{ kind: 'set_atmosphere', weather: weatherOverride }])
      }
      asyncTasks.push(
        (async () => {
          try {
            const run = await runMapGraph(graphId, {
              targetMap: target,
              ...(seed !== undefined && seed !== 0 ? { seed } : {})
            })
            if (run.out && target) {
              const applied = applyMapGraph(target, run)
              appliedLog.push(`Map mutated by "${run.graph.name}": ${applied}`)
            } else if (!run.out) {
              appliedLog.push(`Map Graph "${run.graph.name}" produced no Map output`)
            }
          } catch (err) {
            noteFailure(err, 'logicBoard', `Could not run Map Graph "${graphId}"`)
          }
        })()
      )
      const msg = `Running Map Graph "${graphId}" on ${targetMap}${seed ? ` (seed ${seed})` : ''}`
      appliedLog.push(msg)
      return { ok: true, summary: msg }
    },
    setMapWeather: (_targetMap, weather, mood, intensity, vfxPrefab) =>
      mutate([
        {
          kind: 'set_atmosphere',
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
      ]),
    toggleMapLayer: (targetMap, layerId, visible) => {
      const mapId = resolveMapId(targetMap)
      if (!mapId || !layerId) {
        const msg = `Layer "${layerId}" → ${visible ? 'visible' : 'hidden'}`
        appliedLog.push(msg)
        return msg
      }
      return mutate([{ kind: 'toggle_map_layer', mapId, layerId, visible }])
    },
    controlSpawner: (targetMap, spawnerId, action) => {
      const mapId = resolveMapId(targetMap)
      const msg = `Spawner "${spawnerId}" on ${mapId || targetMap} → ${action}`
      appliedLog.push(msg)
      return msg
    },
    spawnEntity: (targetMap, pos, creatureId, count) => {
      const ids = Array.from({ length: count }, (_, i) => `${creatureId || 'creature'}_${i + 1}`)
      const msg = `Spawned ${count}x "${creatureId || 'creature'}" on ${targetMap} at (${pos[0]}, ${pos[1]})`
      appliedLog.push(msg)
      return { ids, summary: msg }
    },
    factionShift: (factionId, powerDelta, stance, notice) => {
      if (factionId && hasWorld && save) {
        const validStance =
          stance === 'allied' || stance === 'friendly' || stance === 'neutral' || stance === 'unfriendly' || stance === 'hostile'
            ? stance
            : undefined
        return mutate([
          {
            kind: 'shift_faction',
            factionId,
            powerDelta,
            ...(validStance ? { stance: validStance } : {})
          }
        ])
      }
      const msg = `Faction "${factionId || 'faction'}" power ${powerDelta >= 0 ? '+' : ''}${powerDelta}${stance ? ` (${stance})` : ''}${notice ? ` — ${notice}` : ''}`
      appliedLog.push(msg)
      return msg
    },
    advanceClock: (minutes) => {
      if (hasWorld && save) {
        saves.change(save.id, (s) => ({ ...s, clock: { ...s.clock, time: s.clock.time + minutes } }))
      }
      const msg = `Advanced world clock by ${minutes}m`
      appliedLog.push(msg)
      return msg
    },
    logAlmanac: (text) => {
      const cleanText = text.trim()
      if (cleanText && hasWorld) {
        const targetAlm =
          (save?.almanacId ? almanacs.find(save.almanacId) : undefined) ??
          almanacs.list().find((a) => a.worldId === worldId)
        if (targetAlm) {
          try {
            almanacs.recordEntry(targetAlm.id, {
              kind: 'world',
              title: board.title || 'World Event',
              summary: cleanText
            })
            const msg = `Recorded in Almanac "${targetAlm.title}": ${cleanText}`
            appliedLog.push(msg)
            return msg
          } catch (err) {
            noteFailure(err, 'logicBoard', `Could not record Almanac entry from "${board.title}"`)
          }
        }
      }
      const msg = `Almanac: ${cleanText || '(entry)'}`
      appliedLog.push(msg)
      return msg
    },
    playVfx: (targetMap, pos, prefab, intensity) => {
      const cleanId = prefab.trim()
      if (cleanId && req.onPlayVfx) {
        req.onPlayVfx({
          worldId,
          mapRef: targetMap || activeMapRef,
          position: pos,
          prefabId: cleanId,
          intensity: Number.isFinite(intensity) ? intensity : 1
        })
      }
      const msg = `Played VFX "${cleanId || 'fx'}" (x${intensity}) on ${targetMap} at (${pos[0]}, ${pos[1]})`
      appliedLog.push(msg)
      return msg
    },
    emitSignal: (signal, payload) => {
      const msg = `Emitted signal "${signal}"${payload ? ` (${payload})` : ''}`
      appliedLog.push(msg)
      return msg
    },
    callLogicBoard: (boardId) => {
      const depth = req.depth ?? 0
      if (boardId && depth < 4) {
        asyncTasks.push(
          runLogicBoardLive({
            ...req,
            boardId,
            board: null,
            depth: depth + 1
          })
            .then((nested) => {
              appliedLog.push(...nested.appliedLog)
            })
            .catch((err) => noteFailure(err, 'logicBoard', `Could not call nested Logic Board "${boardId}"`))
        )
      }
      const msg = `Called Logic Board "${boardId}"`
      appliedLog.push(msg)
      return msg
    },
    invokeStoryboard: (storyboardId) => {
      const cleanId = storyboardId.trim()
      if (cleanId && req.onInvokeStoryboard) {
        req.onInvokeStoryboard({ worldId, storyboardId: cleanId })
      }
      const msg = `Invoked Storyboard "${cleanId}"`
      appliedLog.push(msg)
      return msg
    },
    openShop: ({ title, shopKey, tableId, buyRate, sellRate }) => {
      if (req.onOpenShop) {
        req.onOpenShop({ worldId, title, shopKey, tableId, buyRate, sellRate })
      }
      const msg = `Opened Shop "${title}"`
      appliedLog.push(msg)
      return msg
    },
    openRest: ({ title, mode, fullRestore }) => {
      if (fullRestore && hasWorld) {
        const cat = gameCatalog()
        for (const id of partyIds) {
          const resolved = findSheet(id, worldId)
          if (!resolved) continue
          const sheet = getSheet(resolved)
          if (!sheet?.game) continue
          const ent = GameEntity.fromRecord(sheet.game, cat)
          const hp = ent.comp(Body)
          if (hp) hp.set(hp.max())
          setGame(resolved, ent.toRecord())
        }
      }
      if (req.onOpenRest) {
        req.onOpenRest({ worldId, title, mode })
      }
      const msg = `Opened ${mode} Rest "${title}"${fullRestore ? ' (party restored)' : ''}`
      appliedLog.push(msg)
      return msg
    },
    skillCheck: (targetId, checkId, dc) => {
      const roll = 1 + Math.floor(Math.random() * 20)
      const passed = roll >= dc
      const msg = `${targetId} rolled ${checkId} (${roll} vs DC ${dc}) → ${passed ? 'Pass' : 'Fail'}`
      appliedLog.push(msg)
      return { passed, total: roll, summary: msg }
    }
  }

  const doc = storyboardToLogicGraphDoc(board)
  const evalResult = evaluateLogicBoard(doc, {
    worldId,
    activeMapRef,
    triggererId,
    sourceId: req.sourceId ?? 'user_manual_run',
    position: req.position ?? [0, 0],
    signal: req.signal ?? '',
    seed: req.seed ?? Date.now(),
    services,
    ...(req.resumeFrom ? { resumeFrom: req.resumeFrom } : {})
  })

  if (asyncTasks.length > 0) {
    await Promise.all(asyncTasks)
  }

  return {
    ...evalResult,
    appliedLog
  }
}
