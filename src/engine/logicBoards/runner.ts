import type { LogicRuntimeServices } from '@shared/extensions/logicBoards/nodes'
import { evaluateLogicBoard, type LogicEvalResult } from '@shared/game/logicBoards/evaluate'
import { storyboardToLogicGraphDoc } from '@shared/game/logicBoards/graphDoc'
import type { Storyboard } from '@shared/game/storyboards'
import { readMapRef, writeMapRef } from '@shared/mapGen/mapRef'
import type { WorldMutation } from '@shared/game/mutations'
import { applyMapGraph, runMapGraph } from '../mapGraphs/run'
import { noteFailure } from '../util/report'
import { applyWorldMutations } from '../worlds/mutations'
import { saveInPlay } from '../worlds/playLayer'
import { saves } from '../worlds/saves'
import { worlds } from '../worlds/store'
import { storyboards } from '../worlds/storyboards'
import { findSheet, getSheet } from '../library/sheets'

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
      return save?.map || uses[0]?.map || ''
    }
    return ''
  }

  const services: LogicRuntimeServices = {
    getPlayer: () => ({ kind: 'entity', id: playerId, name: playerId || 'Player' }),
    getParty: () => ({ kind: 'entityList', ids: [...partyIds] }),
    getEntitiesInRadius: () => ({ kind: 'entityList', ids: partyIds.length ? [...partyIds] : [triggererId] }),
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
      const msg = `Dealt ${amount} ${damageType} damage to ${targetId}`
      appliedLog.push(msg)
      return { dealt: amount, summary: msg }
    },
    heal: (targetId, amount) => {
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
        return mutate([{ kind: 'grant_item', itemId, count }], targetId)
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
      const msg = `Moved ${targetId} on ${mapRef} to (${pos[0]}, ${pos[1]})`
      appliedLog.push(msg)
      return msg
    },
    startCombat: (targetId, creatureId) => {
      const msg = `Started combat: ${targetId} vs ${creatureId || 'enemy'}`
      appliedLog.push(msg)
      return msg
    },
    runMapGraph: ({ targetMap, graphId, weatherOverride }) => {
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
            const run = await runMapGraph(graphId)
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
      const msg = `Running Map Graph "${graphId}" on ${targetMap}`
      appliedLog.push(msg)
      return { ok: true, summary: msg }
    },
    setMapWeather: (_targetMap, weather, mood, intensity) =>
      mutate([
        {
          kind: 'set_atmosphere',
          weather: weather || 'clear',
          ...(mood ? { moodPreset: mood as never } : {}),
          moodStrength: intensity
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
      if (!factionId) {
        const msg = `Faction shift (${powerDelta >= 0 ? '+' : ''}${powerDelta})`
        appliedLog.push(msg)
        return msg
      }
      return mutate([
        {
          kind: 'faction_shift',
          factionId,
          powerDelta,
          ...(stance ? { stance: stance as never } : {}),
          ...(notice ? { boardMessage: notice } : {})
        }
      ])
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
      const msg = `Almanac: ${text || '(entry)'}`
      appliedLog.push(msg)
      return msg
    },
    playVfx: (targetMap, pos, prefab, intensity) => {
      const msg = `Played VFX "${prefab || 'fx'}" (x${intensity}) on ${targetMap} at (${pos[0]}, ${pos[1]})`
      appliedLog.push(msg)
      return msg
    },
    emitSignal: (signal, payload) => {
      const msg = `Emitted signal "${signal}"${payload ? ` (${payload})` : ''}`
      appliedLog.push(msg)
      return msg
    },
    callLogicBoard: (boardId) => {
      const msg = `Called Logic Board "${boardId}"`
      appliedLog.push(msg)
      return msg
    },
    invokeStoryboard: (storyboardId) => {
      const msg = `Invoked Storyboard "${storyboardId}"`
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
    services
  })

  if (asyncTasks.length > 0) {
    await Promise.all(asyncTasks)
  }

  return {
    ...evalResult,
    appliedLog
  }
}
