import { EventEmitter } from 'node:events'
import fs from 'node:fs'
import path from 'node:path'
import { GameEntity } from '@shared/game/core'
import { contest, rollCheck } from '@shared/game/rules'
import { cleanStoryboard, starterOpeningStoryboard, type Storyboard } from '@shared/game/storyboards'
import { gameCatalog } from '../../modules/game/characters'
import { findSheet, getSheet } from '../library/sheets'
import { ToolError } from '../tools/types'
import { readJson, writeJson } from '../util/fs'
import { saveInPlay } from './playLayer'
import { saves } from './saves'
import { WorldError, worlds } from './store'

const DIR_NAME = 'storyboards'

class StoryboardStore extends EventEmitter {
  private dir(worldId: string): string {
    return path.join(worlds.folder(worldId), DIR_NAME)
  }

  private file(worldId: string, id: string): string {
    return path.join(this.dir(worldId), `${id}.json`)
  }

  list(worldId: string): Storyboard[] {
    if (!worlds.exists(worldId)) return []
    const dir = this.dir(worldId)
    if (!fs.existsSync(dir)) return []
    const out: Storyboard[] = []
    for (const entry of fs.readdirSync(dir)) {
      if (!entry.endsWith('.json')) continue
      const fallbackId = entry.slice(0, -5)
      const raw = readJson<unknown>(path.join(dir, entry), null)
      const cleaned = cleanStoryboard(raw, worldId, fallbackId)
      if (cleaned) out.push(cleaned)
    }
    return out.sort((a, b) => b.updatedAt - a.updatedAt)
  }

  get(worldId: string, id: string): Storyboard | null {
    if (!worlds.exists(worldId)) return null
    const fp = this.file(worldId, id)
    if (!fs.existsSync(fp)) return null
    return cleanStoryboard(readJson<unknown>(fp, null), worldId, id)
  }

  save(worldId: string, raw: unknown, previousId?: string | null): Storyboard {
    if (!worlds.exists(worldId)) throw new WorldError(`There is no world "${worldId}".`)
    const cleaned = cleanStoryboard(raw, worldId, previousId ?? undefined)
    if (!cleaned) throw new ToolError('Invalid storyboard data.')
    const finalBoard: Storyboard = { ...cleaned, worldId, updatedAt: Date.now() }
    const dir = this.dir(worldId)
    fs.mkdirSync(dir, { recursive: true })
    if (previousId && previousId !== finalBoard.id) {
      const oldFile = this.file(worldId, previousId)
      if (fs.existsSync(oldFile)) fs.unlinkSync(oldFile)
    }
    writeJson(this.file(worldId, finalBoard.id), finalBoard)
    this.emit('changed', worldId)
    return finalBoard
  }

  createStarter(worldId: string, title?: string): Storyboard {
    if (!worlds.exists(worldId)) throw new WorldError(`There is no world "${worldId}".`)
    const existing = new Set(this.list(worldId).map((b) => b.id))
    let id = 'opening_awakening'
    let n = 2
    while (existing.has(id)) {
      id = `storyboard_${n++}`
    }
    const starter = starterOpeningStoryboard(worldId, id)
    if (title?.trim()) starter.title = title.trim()
    return this.save(worldId, starter)
  }

  remove(worldId: string, id: string): boolean {
    if (!worlds.exists(worldId)) return false
    const fp = this.file(worldId, id)
    if (!fs.existsSync(fp)) return false
    fs.unlinkSync(fp)
    this.emit('changed', worldId)
    return true
  }

  markCompleted(worldId: string, storyboardId: string): boolean {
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
 */
export function rollStoryScrollCheck(req: {
  world: string
  actorSheet: string
  checkId: string
  dc: number
}): { passed: boolean; total: number; roll: number; bonus: number; label: string; dc: number } {
  const cat = gameCatalog()
  const resolved = findSheet(req.actorSheet, req.world) ?? req.actorSheet
  const s = getSheet(resolved)
  const checkDef = cat.check(req.checkId) ?? cat.checks().find((c) => c.label.toLowerCase() === req.checkId.toLowerCase()) ?? null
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
  const raw = rollDie(20)
  return {
    passed: raw >= req.dc,
    total: raw,
    roll: raw,
    bonus: 0,
    label: req.checkId,
    dc: req.dc
  }
}
