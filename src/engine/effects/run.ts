import '@shared/game/components'
import { effectTargetKey, placedKey, type EffectOutcome, type PlacedRef, type EffectResult, type EffectRun, type EffectTargetRef } from '@shared/effects'
import { Effects, type ActionEvent, type UseContext } from '@shared/game/components'
import { createComponent, GameEntity, type Catalog, type ComponentDef, type ComponentRecord } from '@shared/game/core'
import { evaluateHeadlessGraph } from '@shared/game/headlessGraph'
import type { Storyboard } from '@shared/game/storyboards'
import type { CharacterSheet } from '@shared/types'
import { actorLink, npcActorId, splitNpcRef } from '@shared/worldNpcs'
import { factions } from '../factions/store'
import { findSheet, getSheet, setGame } from '../library/sheets'
import { ToolError } from '../tools/types'
import { noteFailure } from '../util/report'
import { applyWorldMutations } from '../worlds/mutations'
import { saveInPlay } from '../worlds/playLayer'
import { saves } from '../worlds/saves'
import { worlds } from '../worlds/store'
import { storyboards } from '../worlds/storyboards'
import { advanceWorldTime, longRest, shortRest } from '../worlds/time'
import { effectCatalog } from './catalog'
import { worldAct } from './acts'
import { placedThing } from './placed'
import { dropLostConcentration } from '../../modules/game/characters'
import './acts/flag'
import './acts/loot'
import './acts/worldState'
import './acts/link'

interface Side {
  key: string | null
  token: string | null
  entity: GameEntity
  sheet: CharacterSheet | null
  hittable: boolean
  persist: () => void
}

const bare = (uid: string, name: string, cat: Catalog): GameEntity => new GameEntity(uid, { kind: 'character_template', id: '' }, name, cat)

function sheetSide(ref: string, world: string | null, cat: Catalog): Side {
  const resolvedId = findSheet(ref, world) ?? ref
  const s = getSheet(resolvedId)
  const entity = s.game ? GameEntity.fromRecord(s.game, cat) : bare(s.id, s.title, cat)
  entity.link = actorLink(s.id)
  return {
    key: `sheet:${s.id}`,
    token: s.id,
    entity,
    sheet: s,
    hittable: Boolean(s.game),
    persist: () => (s.game ? setGame(s.id, entity.toRecord()) : undefined)
  }
}

function creatureSide(uid: string, world: string | null, cat: Catalog): Side {
  const candidate = splitNpcRef(uid) ? uid : world ? npcActorId(world, uid) : uid
  const resolved = findSheet(candidate, world)
  if (!resolved) throw new ToolError('That NPC is not in this save.')
  return sheetSide(resolved, world, cat)
}

function built(uid: string, name: string, defs: ComponentDef[], cat: Catalog): GameEntity {
  const entity = bare(uid, name, cat)
  for (const def of defs) {
    const made = createComponent(def)
    if (made) entity.add(made)
  }
  return entity
}

const thingSide = (name: string, cat: Catalog): Side => ({ key: null, token: null, entity: bare('user', name, cat), sheet: null, hittable: true, persist: () => undefined })

function placedSide(at: PlacedRef, world: string | null, cat: Catalog): Side {
  const found = world ? placedThing(world, at.map, at.id) : null
  if (!world || !found) throw new ToolError('That is not on the map.')
  const key = placedKey(at)
  const kept = saveInPlay(world, true)?.placed[key]
  const entity = kept ? GameEntity.fromRecord(kept, cat) : built(key, found.name, found.comps, cat)
  return {
    key,
    token: null,
    entity,
    sheet: null,
    hittable: found.comps.length > 0,
    persist: () => {
      const now = saveInPlay(world, true)
      if (now && found.comps.length) saves.write({ ...now, placed: { ...now.placed, [key]: entity.toRecord() } })
    }
  }
}

function resolveSide(ref: EffectTargetRef, world: string | null, cat: Catalog): Side {
  if (ref.placed) return placedSide(ref.placed, world, cat)
  if (ref.sheet) return sheetSide(ref.sheet, world, cat)
  if (ref.creature) return creatureSide(ref.creature, world, cat)
  throw new ToolError('There is nothing to target.')
}

const recordDef = (r: ComponentRecord): ComponentDef => ({ type: r.type, ...r.params, comps: r.comps.map(recordDef) })

const MAX_DEPTH = 8

function dayPhaseFromSeconds(seconds: number): 'dawn' | 'day' | 'dusk' | 'night' {
  const hour = Math.floor((seconds % 86400) / 3600)
  if (hour >= 5 && hour < 8) return 'dawn'
  if (hour >= 8 && hour < 18) return 'day'
  if (hour >= 18 && hour < 21) return 'dusk'
  return 'night'
}

function resolveStoryboardForEffects(world: string | null, id: string): Storyboard | null {
  const key = id.trim()
  if (!key) return null
  if (world) {
    const inWorld = storyboards.get(world, key)
    if (inWorld) return inWorld
  }
  return storyboards.get('', key)
}

export function runEffects(req: EffectRun): EffectOutcome {
  const cat = effectCatalog()
  if (!cat) throw new ToolError('The game module is not available.')
  const lines: string[] = []
  const view: EffectOutcome['view'] = []
  const dry = req.dry === true
  const world = req.world?.trim() || null
  const hasWorld = Boolean(world && worlds.exists(world))
  const save = hasWorld && world ? saveInPlay(world, true) : null
  const playFactions = hasWorld && world ? factions.list(world, 'play') : []
  const nowSeconds = save?.clock?.time ?? Math.floor(Date.now() / 1000)

  const evalStoryboard = (id: string, selfEntity: GameEntity | undefined, actorSheet: string | null): ComponentDef[] | null => {
    const board = resolveStoryboardForEffects(world, id)
    if (!board) return null
    const evalRes = evaluateHeadlessGraph(board, {
      flags: { ...(save?.flags ?? {}) },
      factions: playFactions,
      weather: save?.atmosphere?.weather,
      dayPhase: dayPhaseFromSeconds(nowSeconds),
      nowSeconds,
      self: selfEntity,
      emitItemEffects: !save,
      resolveSubGraph: (subId) => resolveStoryboardForEffects(world, subId)
    })
    if (!dry && hasWorld && world && save && evalRes.mutations.length > 0) {
      try {
        const applied = applyWorldMutations(world, evalRes.mutations, { actorSheet })
        lines.push(...applied.log)
      } catch (err) {
        noteFailure(err, 'storyboard', `Could not apply mutations for "${board.title}"`)
      }
    }
    if (!dry && hasWorld && save && evalRes.clockOps.length > 0) {
      const sheets = save.party?.length ? save.party : actorSheet ? [actorSheet] : []
      for (const op of evalRes.clockOps) {
        try {
          if (op.restKind === 'short') {
            shortRest(save.id, sheets, {})
            lines.push('Completed a short rest')
          } else if (op.restKind === 'long') {
            longRest(save.id, sheets)
            lines.push('Completed a long rest')
          } else if (op.minutes > 0) {
            advanceWorldTime(save.id, op.minutes * 60, op.source, sheets)
            lines.push(`Advanced clock by ${op.minutes} min`)
          }
        } catch (err) {
          noteFailure(err, 'storyboard', `Could not apply clock operation for "${board.title}"`)
        }
      }
    }
    return evalRes.effects
  }

  const user: Side = req.user ? resolveSide(req.user, world, cat) : thingSide('The user', cat)
  const same = effectTargetKey(req.target) !== null && effectTargetKey(req.target) === effectTargetKey(req.user)
  const target = req.target && !same ? resolveSide(req.target, world, cat) : null
  const acted = target ?? user
  const actorSheet = acted.sheet?.id ?? user.sheet?.id ?? save?.party?.[0] ?? null

  const defs = [...(req.pieces ?? []).map(recordDef), ...(req.defs ?? [])]
  if (req.action) {
    const own = evalStoryboard(req.action, user.entity, actorSheet)
    if (!own) throw new ToolError('That storyboard no longer exists.')
    defs.push(...own)
  }
  const results: EffectResult[] = []
  if (!acted.hittable) return { results, lines, view }
  const addPieces = (host: Effects, list: ComponentDef[]) => {
    for (const def of list) {
      const made = createComponent(def)
      if (made && made.canApply(host) === true) host.add(made)
    }
  }
  const action = new Effects({ id: req.action ?? 'effects' })
  addPieces(action, defs)
  user.entity.add(action)
  user.entity.start()
  if (acted !== user) acted.entity.start()
  try {
    let depth = 0
    const runStored = (id: string, event: ActionEvent): boolean => {
      if (depth >= MAX_DEPTH) return false
      const own = evalStoryboard(id, event.target ?? user.entity, actorSheet)
      if (!own) return false
      if (!own.length) return true
      const inner = new Effects({ id })
      addPieces(inner, own)
      user.entity.add(inner)
      depth++
      try {
        inner.fire('OnUse', { ...ctx, target: event.target })
      } finally {
        depth--
        user.entity.remove(inner)
      }
      return true
    }
    const ctx: UseContext = {
      user: user.entity,
      target: acted.entity,
      at: null,
      distance: 0,
      collect: (result) => results.push({ ...result, target: result.target === user.entity.uid ? user.key : result.target === acted.entity.uid ? acted.key : result.target }),
      runStored,
      view: (event) => {
        const side = event.entity === user.entity.uid ? user : acted
        const act = worldAct(event.kind)
        if (!act) return void view.push({ kind: event.kind, data: event.data, target: side.token })
        if (dry) return
        const line = act(event.data, { world: req.world ?? null, target: side.entity, targetKey: side.key, catalog: cat })
        if (line) lines.push(line)
      }
    }
    action.fire('OnUse', ctx)
    if (req.event && req.event !== 'OnUse') action.fire(req.event, ctx)
    dropLostConcentration(acted === user ? [user.entity] : [user.entity, acted.entity])
    if (!dry) {
      user.persist()
      if (acted !== user) acted.persist()
    }
  } finally {
    user.entity.stop()
    if (acted !== user) acted.entity.stop()
  }
  return { results, lines, view }
}

export function signalPlaced(world: string, at: PlacedRef, signal: string, payload: Record<string, unknown>): EffectOutcome {
  const cat = effectCatalog()
  if (!cat) throw new ToolError('The game module is not available.')
  const lines: string[] = []
  const view: EffectOutcome['view'] = []
  const results: EffectResult[] = []
  const side = placedSide(at, world, cat)
  if (!side.hittable) return { results, lines, view }
  side.entity.start()
  try {
    side.entity.signals.emit(signal, {
      ...payload,
      collect: (result: EffectResult) => results.push(result),
      view: (event: { kind: string; data: Record<string, unknown> }) => {
        const act = worldAct(event.kind)
        if (!act) return void view.push({ kind: event.kind, data: event.data, target: null })
        const line = act(event.data, { world, target: side.entity, targetKey: side.key, catalog: cat })
        if (line) lines.push(line)
      }
    })
    side.persist()
  } finally {
    side.entity.stop()
  }
  return { results, lines, view }
}
