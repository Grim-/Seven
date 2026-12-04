import { EventEmitter } from 'node:events'
import fs from 'node:fs'
import path from 'node:path'
import { toId } from '@shared/ids'
import { GameEntity } from '@shared/game/core'
import { contest, rollCheck } from '@shared/game/rules'
import {
  cleanStoryboard,
  starterActionStoryboard,
  starterBlankStoryboard,
  starterChatStoryboard,
  starterDecisionStoryboard,
  starterOpeningStoryboard,
  type Storyboard,
  type StoryboardStarterKind
} from '@shared/game/storyboards'
import { gameCatalog } from '../../modules/game/characters'
import { findSheet, getSheet } from '../library/sheets'
import { ToolError } from '../tools/types'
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
    const out: Storyboard[] = []
    for (const entry of fs.readdirSync(dir)) {
      if (!entry.endsWith('.json')) continue
      const fallbackId = entry.slice(0, -5)
      const raw = readJson<unknown>(path.join(dir, entry), null)
      const cleaned = cleanStoryboard(raw, standalone ? '' : worldId, fallbackId)
      if (cleaned) out.push(cleaned)
    }
    return out.sort((a, b) => b.updatedAt - a.updatedAt)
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

  createStarter(worldId: string, title?: string, starterKind?: StoryboardStarterKind): Storyboard {
    const standalone = this.isStandalone(worldId)
    const normalizedWorld = standalone ? '' : worldId
    if (!standalone && !worlds.exists(worldId)) throw new WorldError(`There is no world "${worldId}".`)
    const basePrefix =
      starterKind === 'decision'
        ? 'decision'
        : starterKind === 'action'
          ? 'action_check'
          : starterKind === 'blank'
            ? 'storyboard'
            : standalone
              ? 'chat_prelude'
              : 'opening_awakening'
    const id = this.freeId(normalizedWorld, basePrefix)
    let starter: Storyboard
    if (starterKind === 'decision') starter = starterDecisionStoryboard(id, title?.trim() || 'Quick Decision')
    else if (starterKind === 'action') starter = starterActionStoryboard(id, title?.trim() || 'Action Check')
    else if (starterKind === 'blank') starter = starterBlankStoryboard(normalizedWorld, id, title?.trim() || 'New Storyboard')
    else starter = standalone ? starterChatStoryboard(id) : starterOpeningStoryboard(normalizedWorld, id)
    if (title?.trim()) starter.title = title.trim()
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
    const prev = save.completedStoryboards ?? []
    if (prev.includes(storyboardId)) return true
    saves.change(save.id, (s) => ({
      ...s,
      completedStoryboards: [...new Set([...(s.completedStoryboards ?? []), storyboardId])]
    }))
    return true
  }
}

export const storyboards = new StoryboardStore()

const rollDie = (sides: number): number => 1 + Math.floor(Math.random() * sides)

/**
 * Rolls a live skill/stat check for a *Pathfinder: WOTR* Story Scroll choice against `dc`.
 * Gracefully rolls a standalone d20 check when run outside a World / without an actor sheet.
 */
export function rollStoryScrollCheck(req: {
  world: string
  actorSheet: string
  checkId: string
  dc: number
}): { passed: boolean; total: number; roll: number; bonus: number; label: string; dc: number } {
  const cat = gameCatalog()
  const checkDef = cat.check(req.checkId) ?? cat.checks().find((c) => c.label.toLowerCase() === req.checkId.toLowerCase()) ?? null
  if (req.actorSheet && req.world) {
    const resolved = findSheet(req.actorSheet, req.world) ?? req.actorSheet
    const s = getSheet(resolved)
    if (s.game && checkDef) {
      const ent = GameEntity.fromRecord(s.game, cat)
      const rolled = rollCheck(ent, checkDef, rollDie)
      const result = contest(rolled, { dc: req.dc })
      return {
        passed: result.passed,
        total: rolled.total,
        roll: rolled.roll,
        bonus: rolled.bonus,
        label: checkDef.label,
        dc: req.dc
      }
    }
  }
  const raw = rollDie(20)
  return {
    passed: raw >= req.dc,
    total: raw,
    roll: raw,
    bonus: 0,
    label: checkDef?.label ?? req.checkId,
    dc: req.dc
  }
}
