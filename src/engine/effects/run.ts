import { mapStateKey } from '@shared/game/interior'
import '@shared/game/components'
import { beingOf, putBeing } from '@shared/game/beings'
import { effectTargetKey, placedKey, type EffectOutcome, type PlacedRef, type EffectResult, type EffectRun, type EffectTargetRef } from '@shared/effects'
import { Body, Effects, type ActionEvent, type UseContext } from '@shared/game/components'
import type { GameSave } from '@shared/game/save'
import { createComponent, GameEntity, roll, type Catalog, type ComponentDef, type ComponentRecord, type SignalContext, type SignalDef, type SignalPayload } from '@shared/game/core'
import type { Storyboard } from '@shared/game/storyboards'
import type { CharacterSheet } from '@shared/types'
import { actorLink, npcActorId, splitNpcRef } from '@shared/worldNpcs'
import { findSheet, getSheet, setGame } from '../library/sheets'
import { runEffectOutcome } from '../storyboards/cues'
import { startRun } from '../storyboards/runner'
import { ToolError } from '../tools/types'
import { spawnedNow } from '../worlds/placedSpawn'
import { saveInPlay } from '../worlds/playLayer'
import { saves } from '../worlds/saves'
import { worlds } from '../worlds/store'
import { storyboards } from '../worlds/storyboards'
import { effectCatalog } from './catalog'
import { worldAct } from './acts'
import { placedThing } from './placed'
import { settling } from './settle'
import { dropLostConcentration } from '../../modules/game/characters'
import './acts/flag'
import './acts/loot'
import './acts/worldState'
import './acts/link'
import './acts/wireRunners'
import './acts/spawn'
import './acts/startCombat'
import './acts/recruit'
import './acts/rest'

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

const thingSide = (name: string, cat: Catalog): Side => ({ key: null, token: null, entity: bare('user', name, cat), sheet: null, hittable: true, persist: () => undefined })

function placedSide(at: PlacedRef, world: string | null, cat: Catalog): Side {
  const found = world ? placedThing(world, at.map, at.id) : null
  if (!world || !found) throw new ToolError('That is not on the map.')
  const key = placedKey(at)
  const save = saveInPlay(world, true)
  if (!save) throw new ToolError('No active save in play.')
  const storageKey = placedKey({ ...at, map: mapStateKey(save, at.map) })
  const kept = (save.placed[storageKey] ? save : spawnedNow(save)).placed[storageKey]
  if (!kept) throw new ToolError(`${found.name} has not been spawned in this save: nobody has been on its map.`)
  const entity = GameEntity.fromRecord(kept, cat)
  return {
    key,
    token: null,
    entity,
    sheet: null,
    hittable: true,
    persist: () => {
      const now = saveInPlay(world, true)
      if (now) saves.write({ ...now, placed: { ...now.placed, [storageKey]: entity.toRecord() }, thingFlags: withDownFlag(now.thingFlags, key, entity) })
    }
  }
}

/** A placed thing's Body state flag (for example broken) follows its Body: set while down, cleared once back up. */
function withDownFlag(thingFlags: GameSave['thingFlags'], key: string, entity: GameEntity): GameSave['thingFlags'] {
  const body = entity.comp(Body)
  const flag = body?.downFlag
  if (!body || !flag) return thingFlags
  const own = thingFlags[key] ?? {}
  if (body.isDead === (own[flag] === true)) return thingFlags
  const { [flag]: _cleared, ...rest } = own
  return { ...thingFlags, [key]: body.isDead ? { ...own, [flag]: true } : rest }
}

export function placedEntity(world: string, at: PlacedRef): GameEntity | null {
  const cat = effectCatalog()
  return cat ? placedSide(at, world, cat).entity : null
}

/** Something a verb or effect acts on (a character, a creature or a placed thing) as an entity, and how to save it back. */
export function sideOf(world: string, ref: EffectTargetRef): { entity: GameEntity; persist: () => void } {
  const cat = effectCatalog()
  if (!cat) throw new ToolError('The game catalog is not loaded.')
  const side = resolveSide(ref, world, cat)
  return { entity: side.entity, persist: side.persist }
}

function resolveSide(ref: EffectTargetRef, world: string | null, cat: Catalog): Side {
  const uid = ref.sheet ?? ref.creature
  const save = world && uid ? saveInPlay(world, false) : null
  const being = save && uid ? beingOf(save, uid) : null
  if (being && save) {
    const entity = GameEntity.fromRecord(being.entity, cat)
    return {
      entity, key: effectTargetKey(ref), token: entity.uid, sheet: null, hittable: true,
      persist: () => saves.change(save.id, latest => {
        const current = beingOf(latest, entity.uid)
        return current ? putBeing(latest, { ...current, entity: entity.toRecord() }) : latest
      })
    }
  }
  if (ref.placed) return placedSide(ref.placed, world, cat)
  if (ref.sheet) return sheetSide(ref.sheet, world, cat)
  if (ref.creature) return creatureSide(ref.creature, world, cat)
  throw new ToolError('There is nothing to target.')
}

const recordDef = (r: ComponentRecord): ComponentDef => ({ type: r.type, ...r.params, comps: r.comps.map(recordDef) })

const MAX_DEPTH = 8

/** How many boards deep a piece chain is, so a board that triggers itself cannot spiral. */
let boardDepth = 0

function resolveStoryboardForEffects(world: string | null, id: string): Storyboard | null {
  const key = id.trim()
  if (!key) return null
  if (world) {
    const inWorld = storyboards.get(world, key)
    if (inWorld) return inWorld
  }
  return storyboards.get('', key)
}

export const runEffects = (req: EffectRun): EffectOutcome => settling(() => carryOut(req))

function carryOut(req: EffectRun): EffectOutcome {
  const cat = effectCatalog()
  if (!cat) throw new ToolError('The game module is not available.')
  const lines: string[] = []
  const view: EffectOutcome['view'] = []
  const dry = req.dry === true
  const world = req.world?.trim() || null
  const hasWorld = Boolean(world && worlds.exists(world))
  const save = hasWorld && world ? saveInPlay(world, true) : null

  /**
   * A board a piece or card runs. The board is its own engine run, so its nodes, world changes and
   * effects are the same ones every other caller gets; what it did comes back here as an outcome.
   */
  const runBoard = (id: string, target: EffectTargetRef | null): EffectOutcome | null => {
    const board = resolveStoryboardForEffects(world, id)
    if (!board) return null
    if (dry) return { results: [], lines: [`Runs "${board.title}"`], view: [] }
    if (boardDepth >= MAX_DEPTH) return null
    boardDepth += 1
    try {
      const { run } = startRun({
        world: world ?? '',
        storyboardId: board.id,
        caller: {
          kind: 'piece',
          ref: id,
          linkPath: req.linkPath,
          actorSheet,
          ...(target ?? req.target ? { target: target ?? req.target ?? null } : {}),
          ...(req.user ? { caster: req.user } : {})
        }
      })
      return runEffectOutcome(run)
    } finally {
      boardDepth -= 1
    }
  }

  const user: Side = req.user ? resolveSide(req.user, world, cat) : thingSide('The user', cat)
  const same = effectTargetKey(req.target) !== null && effectTargetKey(req.target) === effectTargetKey(req.user)
  const target = req.target && !same ? resolveSide(req.target, world, cat) : null
  const acted = target ?? user
  const actorSheet = req.actorSheet ?? acted.sheet?.id ?? user.sheet?.id ?? save?.party?.[0] ?? null

  const defs = [...(req.pieces ?? []).map(recordDef), ...(req.defs ?? [])]
  const results: EffectResult[] = []
  if (req.action) {
    const own = runBoard(req.action, req.target ?? null)
    if (!own) throw new ToolError('That storyboard no longer exists.')
    results.push(...own.results)
    lines.push(...own.lines)
    view.push(...own.view)
  }
  if (!acted.hittable) return { results, lines, view }
  const addPieces = (host: Effects, list: ComponentDef[]) => {
    for (const def of list) {
      const made = createComponent(def)
      if (made && made.canApply(host) === true) host.add(made)
    }
  }
  const action = new Effects({ id: req.action ?? 'effects' })
  addPieces(action, defs)
  const heard = new Set<string>()
  for (const event of req.hears ?? []) action.signals.on(event, () => void heard.add(event))
  action.runOn(user.entity)
  user.entity.start()
  if (acted !== user) acted.entity.start()
  try {
    let depth = 0
    const runStored = (id: string, event: ActionEvent): boolean => {
      if (depth >= MAX_DEPTH) return false
      depth++
      try {
        const own = runBoard(id, event.target === acted.entity ? req.target ?? null : null)
        if (!own) return false
        results.push(...own.results)
        lines.push(...own.lines)
        view.push(...own.view)
        return true
      } finally {
        depth--
      }
    }
    const { diceSeed } = req
    let drawn = 0
    const random = diceSeed ? () => roll(diceSeed, `act:${drawn++}`) : Math.random
    const ctx: UseContext = {
      actorSheet,
      ...(diceSeed ? { diceSeed } : {}),
      origin: req.user?.placed ? user.entity.uid : acted.entity.uid,
      ...(req.linkPath ? { linkPath: req.linkPath } : {}),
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
        const line = act(event.data, { outcome: { results, lines, view }, world: req.world ?? null, target: side.entity, targetKey: side.key, token: side.token, actor: actorSheet, catalog: cat, random })
        if (line) lines.push(line)
      }
    }
    action.fire('OnUse', ctx)
    if (req.event && req.event !== 'OnUse') action.fire(req.event, ctx)
    user.entity.remove(action)
    dropLostConcentration(acted === user ? [user.entity] : [user.entity, acted.entity])
    if (!dry) {
      user.persist()
      if (acted !== user) acted.persist()
    }
  } finally {
    user.entity.stop()
    if (acted !== user) acted.entity.stop()
  }
  return { results, lines, view, ...(req.hears ? { heard: [...heard] } : {}) }
}

type HeardFrom = Pick<SignalContext, 'actorSheet' | 'linkPath'>

export const signalPlaced = (world: string, at: PlacedRef, signal: string, context: HeardFrom): EffectOutcome =>
  signalled(world, { placed: at }, context, (entity, ctx) => entity.emitNamed(signal, ctx))

/** Sends a signal with its payload to someone or something in play, and carries out what it answers with. */
export const signalWith = <P extends SignalPayload>(world: string, ref: EffectTargetRef, signal: SignalDef<P>, payload: P, context: HeardFrom): EffectOutcome =>
  signalled(world, ref, context, (entity, ctx) => entity.emit(signal, payload, ctx))

const signalled = (world: string, ref: EffectTargetRef, context: HeardFrom, send: (entity: GameEntity, context: SignalContext) => void): EffectOutcome =>
  settling(() => answered(world, ref, context, send))

function answered(world: string, ref: EffectTargetRef, context: HeardFrom, send: (entity: GameEntity, context: SignalContext) => void): EffectOutcome {
  const cat = effectCatalog()
  if (!cat) throw new ToolError('The game module is not available.')
  const lines: string[] = []
  const view: EffectOutcome['view'] = []
  const results: EffectResult[] = []
  const side = resolveSide(ref, world, cat)
  if (!side.hittable) return { results, lines, view }
  const before = JSON.stringify(side.entity.toRecord())
  side.entity.start()
  try {
    send(side.entity, {
      ...context,
      collect: (result: EffectResult) => results.push(result),
      view: (event: { kind: string; data: Record<string, unknown> }) => {
        const act = worldAct(event.kind)
        if (!act) return void view.push({ kind: event.kind, data: event.data, target: null })
        const line = act(event.data, { outcome: { results, lines, view }, world, target: side.entity, targetKey: side.key, token: side.token, actor: context.actorSheet ?? null, catalog: cat, random: Math.random })
        if (line) lines.push(line)
      }
    })
    if (JSON.stringify(side.entity.toRecord()) !== before) side.persist()
  } finally {
    side.entity.stop()
  }
  return { results, lines, view }
}
