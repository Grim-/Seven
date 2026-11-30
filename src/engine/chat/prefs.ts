import path from 'node:path'
import { EventEmitter } from 'node:events'
import type { ContextPrefs } from '@shared/types'
import { dataRoot, paths } from '../util/paths'
import { readJson, writeJson } from '../util/fs'

const FILE = path.join(dataRoot, 'context-prefs.json')

const DEFAULTS: ContextPrefs = {
  memoryCap: 2000,
  saveChatState: true,
  autoSaveAfterTurn: false,
  cacheDir: '',
  maxSavedCaches: 10,
  maxCacheSizeMb: 0
}

function clean(input: unknown): ContextPrefs {
  const value = (input ?? {}) as Partial<ContextPrefs>
  const cap = typeof value.memoryCap === 'number' && Number.isFinite(value.memoryCap) ? value.memoryCap : DEFAULTS.memoryCap
  const maxSaved = typeof value.maxSavedCaches === 'number' && Number.isFinite(value.maxSavedCaches) ? value.maxSavedCaches : DEFAULTS.maxSavedCaches
  const maxMb = typeof value.maxCacheSizeMb === 'number' && Number.isFinite(value.maxCacheSizeMb) ? value.maxCacheSizeMb : DEFAULTS.maxCacheSizeMb
  const dir = typeof value.cacheDir === 'string' ? value.cacheDir.trim() : DEFAULTS.cacheDir
  return {
    memoryCap: Math.round(Math.min(16000, Math.max(200, cap))),
    saveChatState: typeof value.saveChatState === 'boolean' ? value.saveChatState : DEFAULTS.saveChatState,
    autoSaveAfterTurn: typeof value.autoSaveAfterTurn === 'boolean' ? value.autoSaveAfterTurn : DEFAULTS.autoSaveAfterTurn,
    cacheDir: dir,
    maxSavedCaches: Math.round(Math.min(100, Math.max(1, maxSaved))),
    maxCacheSizeMb: Math.round(Math.min(1024 * 1024, Math.max(0, maxMb)))
  }
}

export function defaultCacheDir(): string {
  return paths.caches
}

export function resolvedCacheDir(prefs: Pick<ContextPrefs, 'cacheDir'> = contextPrefs.get()): string {
  const custom = prefs.cacheDir?.trim()
  return custom ? path.resolve(custom) : paths.caches
}

class ContextPrefsStore extends EventEmitter {
  private prefs: ContextPrefs = clean(readJson(FILE, null))

  get(): ContextPrefs {
    return this.prefs
  }

  set(patch: Partial<ContextPrefs>): ContextPrefs {
    this.prefs = clean({ ...this.prefs, ...patch })
    writeJson(FILE, this.prefs)
    this.emit('changed', this.prefs)
    return this.prefs
  }
}

export const contextPrefs = new ContextPrefsStore()
