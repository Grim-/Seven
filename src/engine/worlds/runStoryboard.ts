import type { EffectOutcome, EffectResult, EffectTargetRef } from '@shared/effects'
import { GameEntity } from '@shared/game/core'
import { evaluateHeadlessGraph } from '@shared/game/headlessGraph'
import { cleanStoryboard, type Storyboard } from '@shared/game/storyboards'
import { gameCatalog } from '../../modules/game/characters'
import { runEffects } from '../effects/run'
import { factions } from '../factions/store'
import { findSheet, getSheet } from '../library/sheets'
import { ToolError } from '../tools/types'
import { noteFailure } from '../util/report'
import { applyWorldMutations } from './mutations'
import { saveInPlay } from './playLayer'
import { worlds } from './store'
import { storyboards } from './storyboards'
import { advanceWorldTime, longRest, shortRest } from './time'

export interface HeadlessStoryboardRunReq {
  world: string
  storyboardId?: string
  board?: Storyboard | null
  actorSheet?: string | null
  caster?: EffectTargetRef | null
  target?: EffectTargetRef | null
  initialVars?: Record<string, string | number | boolean> | null
}

export interface HeadlessStoryboardRunResult {
  results: EffectResult[]
  lines: string[]
  view: EffectOutcome['view']
  mutationsLog: string[]
  log: string[]
  flags: Record<string, string | number | boolean>
}

function resolveBoard(world: string, id?: string, rawBoard?: Storyboard | null): Storyboard | null {
  if (rawBoard) return cleanStoryboard(rawBoard, world, rawBoard.id)
  const key = id?.trim()
  if (!key) return null
  if (world) {
    const inWorld = storyboards.get(world, key)
    if (inWorld) return inWorld
  }
  return storyboards.get('', key)
}

function dayPhaseFromSeconds(seconds: number): 'dawn' | 'day' | 'dusk' | 'night' {
  const hour = Math.floor((seconds % 86400) / 3600)
  if (hour >= 5 && hour < 8) return 'dawn'
  if (hour >= 8 && hour < 18) return 'day'
  if (hour >= 18 && hour < 21) return 'dusk'
  return 'night'
}

function loadSelfEntity(world: string, actorSheet: string | null): GameEntity | undefined {
  if (!actorSheet) return undefined
  try {
    const resolved = findSheet(actorSheet, world || null) ?? actorSheet
    const sheet = getSheet(resolved)
    if (!sheet.game) return undefined
    return GameEntity.fromRecord(sheet.game, gameCatalog())
  } catch (err) {
    noteFailure(err, 'storyboard', `Could not load actor "${actorSheet}" for headless storyboard`)
    return undefined
  }
}

/**
 * Unified server-side runner for any headless Storyboard (Trigger Actions, Map Triggers,
 * World Opening, World Event Outcomes, and Pieces invoking a Storyboard).
 * Hydrates live save flags, factions, weather, clock, actor entity, and sub-graph resolution,
 * then executes returned WorldMutations, Game Effects, and Clock/Rest ops atomically.
 */
export function runHeadlessStoryboard(req: HeadlessStoryboardRunReq): HeadlessStoryboardRunResult {
  const world = req.world?.trim() || ''
  const board = resolveBoard(world, req.storyboardId, req.board)
  if (!board) {
    throw new ToolError(`No storyboard "${req.storyboardId ?? ''}" found to run.`)
  }

  const hasWorld = Boolean(world && worlds.exists(world))
  const save = hasWorld ? saveInPlay(world, true) : null
  const actorSheet =
    req.actorSheet?.trim() ||
    save?.party?.[0] ||
    (hasWorld ? worlds.meta(world).player : null) ||
    null

  const playFactions = hasWorld ? factions.list(world, 'play') : []
  const nowSeconds = save?.clock?.time ?? Math.floor(Date.now() / 1000)
  const self = loadSelfEntity(world, actorSheet)

  const evalRes = evaluateHeadlessGraph(board, {
    flags: { ...(save?.flags ?? {}), ...(req.initialVars ?? {}) },
    factions: playFactions,
    weather: save?.atmosphere?.weather,
    dayPhase: dayPhaseFromSeconds(nowSeconds),
    nowSeconds,
    self,
    emitItemEffects: !save,
    resolveSubGraph: (subId) => resolveBoard(world, subId)
  })

  const mutationsLog: string[] = []
  if (hasWorld && save && evalRes.mutations.length > 0) {
    try {
      const applied = applyWorldMutations(world, evalRes.mutations, { actorSheet })
      mutationsLog.push(...applied.log)
    } catch (err) {
      noteFailure(err, 'storyboard', `Could not apply mutations for "${board.title}"`)
    }
  }

  const results: EffectResult[] = []
  const lines: string[] = []
  const view: EffectOutcome['view'] = []

  if (evalRes.effects.length > 0) {
    const actorRef: EffectTargetRef | null = actorSheet ? { sheet: actorSheet } : null
    const userRef = req.caster ?? actorRef
    const targetRef = req.target ?? actorRef
    const done = runEffects({
      defs: evalRes.effects,
      user: userRef,
      target: targetRef,
      world: hasWorld ? world : null
    })
    results.push(...done.results)
    lines.push(...done.lines)
    view.push(...done.view)
  }

  if (hasWorld && save && evalRes.clockOps.length > 0) {
    const sheets = save.party?.length ? save.party : actorSheet ? [actorSheet] : []
    for (const op of evalRes.clockOps) {
      try {
        if (op.restKind === 'short') {
          shortRest(save.id, sheets, {})
          mutationsLog.push('Completed a short rest')
        } else if (op.restKind === 'long') {
          longRest(save.id, sheets)
          mutationsLog.push('Completed a long rest')
        } else if (op.minutes > 0) {
          advanceWorldTime(save.id, op.minutes * 60, op.source, sheets)
          mutationsLog.push(`Advanced clock by ${op.minutes} min`)
        }
      } catch (err) {
        noteFailure(err, 'storyboard', `Could not apply clock operation for "${board.title}"`)
      }
    }
  }

  return {
    results,
    lines,
    view,
    mutationsLog,
    log: evalRes.log,
    flags: evalRes.flags
  }
}
