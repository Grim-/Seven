import { EventEmitter } from 'node:events'
import fs from 'node:fs'
import path from 'node:path'
import { toId } from '@shared/ids'
import { GameEntity, spawn } from '@shared/game/core'
import { CREATURE_TEMPLATES } from '@shared/game/defs'
import { contest, rollCheck, type CheckRoll } from '@shared/game/rules'
import {
  cleanStoryboard,
  starterActionStoryboard,
  starterAgentCharForgeStoryboard,
  starterBlankStoryboard,
  starterChatStoryboard,
  starterDecisionStoryboard,
  starterOpeningStoryboard,
  starterOutcomeStoryboard,
  starterPortalStoryboard,
  starterShopStoryboard,
  starterTrapStoryboard,
  type Storyboard,
  type StoryboardPresentation,
  type StoryboardStarterKind,
  type StoryboardViewport,
  type TargetWorldMode
} from '@shared/game/storyboards'
import { gameCatalog } from '../../modules/game/characters'
import { findSheet, getSheet } from '../library/sheets'
import { ToolError } from '../tools/types'
import { DirIndex } from '../util/dirIndex'
import { readJson, writeJson } from '../util/fs'
import { paths } from '../util/paths'
import { saveInPlay } from './playLayer'
import { saves } from './saves'
import { WorldError, worlds } from './store'

const DIR_NAME = 'storyboards'

class StoryboardStore extends EventEmitter {
  private isStandalone(worldId: string): boolean {
    return !worldId || !worldId.trim()
  }

  private dir(worldId: string): string {
    if (this.isStandalone(worldId)) {
      return path.join(paths.data, DIR_NAME)
    }
    return path.join(worlds.folder(worldId), DIR_NAME)
  }

  fileFor(worldId: string, id: string): string {
    return path.join(this.dir(worldId), `${id}.json`)
  }

  private file(worldId: string, id: string): string {
    return this.fileFor(worldId, id)
  }

  list(worldId: string): Storyboard[] {
    const standalone = this.isStandalone(worldId)
    if (!standalone && !worlds.exists(worldId)) return []
    const dir = this.dir(worldId)
    if (!fs.existsSync(dir)) return []
    // Parsed and cleaned boards are kept per file until the file changes, so listing doesn't re-read every board.
    const out = this.indexFor(dir, standalone ? '' : worldId)
      .values()
      .map((item) => item.value)
    return out.sort((a, b) => b.updatedAt - a.updatedAt)
  }

  private indexes = new Map<string, DirIndex<Storyboard>>()

  private indexFor(dir: string, worldId: string): DirIndex<Storyboard> {
    let index = this.indexes.get(dir)
    if (!index) {
      index = new DirIndex<Storyboard>(
        'storyboards',
        dir,
        (name, isDir) => (!isDir && name.endsWith('.json') ? path.join(dir, name) : null),
        (file) => cleanStoryboard(readJson<unknown>(file, null), worldId, path.basename(file, '.json'))
      )
      this.indexes.set(dir, index)
    }
    return index
  }

  get(worldId: string, id: string): Storyboard | null {
    const standalone = this.isStandalone(worldId)
    if (!standalone && !worlds.exists(worldId)) return null
    const fp = this.file(worldId, id)
    if (!fs.existsSync(fp)) return null
    return cleanStoryboard(readJson<unknown>(fp, null), standalone ? '' : worldId, id)
  }

  save(worldId: string, raw: unknown, previousId?: string | null): Storyboard {
    const standalone = this.isStandalone(worldId)
    const normalizedWorld = standalone ? '' : worldId
    if (!standalone && !worlds.exists(worldId)) throw new WorldError(`There is no world "${worldId}".`)
    const cleaned = cleanStoryboard(raw, normalizedWorld, previousId ?? undefined)
    if (!cleaned) throw new ToolError('Invalid storyboard data.')
    const finalBoard: Storyboard = { ...cleaned, worldId: normalizedWorld, updatedAt: Date.now() }
    const dir = this.dir(normalizedWorld)
    fs.mkdirSync(dir, { recursive: true })
    if (previousId && previousId !== finalBoard.id) {
      const oldFile = this.file(normalizedWorld, previousId)
      if (fs.existsSync(oldFile)) fs.unlinkSync(oldFile)
    }
    writeJson(this.file(normalizedWorld, finalBoard.id), finalBoard)
    this.emit('changed', normalizedWorld)
    return finalBoard
  }

  createStarter(
    worldId: string,
    title?: string,
    starterKind?: StoryboardStarterKind,
    opts?: {
      targetWorldMode?: TargetWorldMode
      targetWorldId?: string
      presentation?: StoryboardPresentation
      description?: string
    }
  ): Storyboard {
    const standalone = this.isStandalone(worldId)
    const normalizedWorld = standalone ? '' : worldId
    if (!standalone && !worlds.exists(worldId)) throw new WorldError(`There is no world "${worldId}".`)
    const PREFIXES: Record<StoryboardStarterKind, string> = {
      prelude: standalone ? 'chat_prelude' : 'opening_awakening',
      agent_char_forge: 'agent_char_forge',
      decision: 'decision',
      action: 'action_check',
      portal: 'portal',
      trap: 'trap',
      shop: 'shop',
      outcome: 'event_outcome',
      blank: 'storyboard'
    }
    const kind: StoryboardStarterKind = starterKind ?? 'prelude'
    const id = this.freeId(normalizedWorld, PREFIXES[kind])
    const label = title?.trim()
    const BUILDERS: Record<StoryboardStarterKind, () => Storyboard> = {
      prelude: () => (standalone ? starterChatStoryboard(id) : starterOpeningStoryboard(normalizedWorld, id)),
      agent_char_forge: () => starterAgentCharForgeStoryboard(normalizedWorld, id, label || 'Agent Character Forge'),
      decision: () => ({ ...starterDecisionStoryboard(id, label || 'Quick Decision'), worldId: normalizedWorld }),
      action: () => ({ ...starterActionStoryboard(id, label || 'Skill Check'), worldId: normalizedWorld }),
      portal: () => starterPortalStoryboard(normalizedWorld, id, label || 'Portal / Doorway'),
      trap: () => starterTrapStoryboard(normalizedWorld, id, label || 'Trap / Hazard'),
      shop: () => starterShopStoryboard(normalizedWorld, id, label || 'Merchant Shop'),
      outcome: () => starterOutcomeStoryboard(normalizedWorld, id, label || 'Event Fallout'),
      blank: () => starterBlankStoryboard(normalizedWorld, id, label || 'New Storyboard')
    }
    const starter = BUILDERS[kind]()
    if (label) starter.title = label
    if (opts?.description?.trim()) starter.description = opts.description.trim()
    if (opts?.targetWorldMode) starter.targetWorldMode = opts.targetWorldMode
    if (opts?.targetWorldId?.trim()) starter.targetWorldId = opts.targetWorldId.trim()
    if (opts?.presentation) starter.presentation = opts.presentation
    return this.save(normalizedWorld, starter)
  }

  /** An id no board in this world is using yet, suffixing `_2`, `_3`… until it is free. */
  freeId(worldId: string, base: string, taken: Iterable<string> = []): string {
    const existing = new Set(this.list(worldId).map((b) => b.id))
    for (const id of taken) existing.add(id)
    const prefix = toId(base) || 'storyboard'
    if (!existing.has(prefix)) return prefix
    let n = 2
    while (existing.has(`${prefix}_${n}`)) n++
    return `${prefix}_${n}`
  }

  saveViewport(worldId: string, id: string, viewport: StoryboardViewport): boolean {
    const standalone = this.isStandalone(worldId)
    if (!standalone && !worlds.exists(worldId)) return false
    const fp = this.file(worldId, id)
    if (!fs.existsSync(fp)) return false
    const existing = cleanStoryboard(readJson<unknown>(fp, null), standalone ? '' : worldId, id)
    if (!existing) return false
    const next: Storyboard = {
      ...existing,
      viewport: {
        x: Math.round(viewport.x * 100) / 100,
        y: Math.round(viewport.y * 100) / 100,
        zoom: Math.max(0.1, Math.min(8, Math.round(viewport.zoom * 1000) / 1000)),
        ...(viewport.lastSelectedNodeId ? { lastSelectedNodeId: viewport.lastSelectedNodeId } : {})
      }
    }
    writeJson(fp, next)
    return true
  }

  remove(worldId: string, id: string): boolean {
    const standalone = this.isStandalone(worldId)
    if (!standalone && !worlds.exists(worldId)) return false
    const fp = this.file(worldId, id)
    if (!fs.existsSync(fp)) return false
    fs.unlinkSync(fp)
    this.emit('changed', standalone ? '' : worldId)
    return true
  }

  markCompleted(worldId: string, storyboardId: string): boolean {
    if (this.isStandalone(worldId)) return true
    const save = saveInPlay(worldId, true)
    if (!save) return false
    this.markCompletedIn(save.id, storyboardId)
    return true
  }

  /** Records a board as completed in one save (for boards that play once per save). */
  markCompletedIn(saveId: string, storyboardId: string): void {
    if (saves.get(saveId).completedStoryboards?.includes(storyboardId)) return
    saves.change(saveId, (s) => ({
      ...s,
      completedStoryboards: [...new Set([...(s.completedStoryboards ?? []), storyboardId])]
    }))
  }
}

export const storyboards = new StoryboardStore()

const rollDie = (sides: number): number => 1 + Math.floor(Math.random() * sides)

export interface StoryCheckRequest {
  world: string
  actorSheet: string
  checkId: string
  dc: number
  againstMode?: 'dc' | 'creature'
  creatureId?: string
  creatureCheckId?: string
}

export interface StoryCheckResponse {
  passed: boolean
  total: number
  roll: number
  bonus: number
  label: string
  dc: number
  opposed?: {
    name: string
    label: string
    roll: number
    bonus: number
    total: number
  }
}

/**
 * Rolls a live skill/stat check for a Story Scroll choice or Skill Check node against a fixed `dc`
 * OR opposed against a catalog creature / NPC sheet.
 * Gracefully rolls a standalone d20 check when run outside a World / without an actor sheet.
 */
export function rollStoryScrollCheck(req: StoryCheckRequest): StoryCheckResponse {
  const cat = gameCatalog()
  const findCheck = (id?: string) =>
    id?.trim()
      ? (cat.check(id.trim()) ?? cat.checks().find((c) => c.label.toLowerCase() === id.trim().toLowerCase()) ?? null)
      : null
  const checkDef = findCheck(req.checkId)

  const fallbackRoll = (checkId: string, label: string): CheckRoll => {
    const r = rollDie(20)
    return { check: checkId, label, faces: [{ sides: 20, face: r }], roll: r, bonus: 0, total: r }
  }

  let playerRoll: CheckRoll | null = null
  if (req.actorSheet && req.world) {
    const resolved = findSheet(req.actorSheet, req.world) ?? req.actorSheet
    const s = getSheet(resolved)
    if (s.game && checkDef) {
      const ent = GameEntity.fromRecord(s.game, cat)
      playerRoll = rollCheck(ent, checkDef, rollDie)
    }
  }
  const rolled: CheckRoll = playerRoll ?? fallbackRoll(req.checkId, checkDef?.label ?? req.checkId)

  if (req.againstMode === 'creature' && req.creatureId?.trim()) {
    const oppId = req.creatureId.trim()
    const oppCheckDef = findCheck(req.creatureCheckId) ?? checkDef
    let oppName = oppId
    let oppEnt: GameEntity | null = null
    const tpl = cat.entity(CREATURE_TEMPLATES, oppId)
    if (tpl) {
      oppName = tpl.name
      oppEnt = spawn(tpl, cat)
    } else if (req.world) {
      const sheetRef = findSheet(oppId, req.world)
      if (sheetRef) {
        const s = getSheet(sheetRef)
        oppName = s.title || oppId
        if (s.game) oppEnt = GameEntity.fromRecord(s.game, cat)
      }
    }
    const oppRolled: CheckRoll =
      oppEnt && oppCheckDef
        ? rollCheck(oppEnt, oppCheckDef, rollDie)
        : fallbackRoll(req.creatureCheckId || req.checkId, oppCheckDef?.label ?? req.creatureCheckId ?? req.checkId)
    const result = contest(rolled, { roll: oppRolled })
    return {
      passed: result.passed,
      total: rolled.total,
      roll: rolled.roll,
      bonus: rolled.bonus,
      label: checkDef?.label ?? req.checkId,
      dc: oppRolled.total,
      opposed: {
        name: oppName,
        label: oppCheckDef?.label ?? req.creatureCheckId ?? req.checkId,
        roll: oppRolled.roll,
        bonus: oppRolled.bonus,
        total: oppRolled.total
      }
    }
  }

  const result = contest(rolled, { dc: req.dc })
  return {
    passed: result.passed,
    total: rolled.total,
    roll: rolled.roll,
    bonus: rolled.bonus,
    label: checkDef?.label ?? req.checkId,
    dc: req.dc
  }
}
