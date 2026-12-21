import path from 'node:path'
import { EventEmitter } from 'node:events'
import { CACHE_SAVE_MODES, type CacheSaveMode, type ContextPrefs } from '@shared/types'
import { dataRoot, paths } from '../util/paths'
import { readJson, writeJson } from '../util/fs'

const FILE = path.join(dataRoot, 'context-prefs.json')

const DEFAULTS: ContextPrefs = {
  memoryCap: 2000,
  linksPerMessage: 8,
  hydrateDepth: 4,
  saveMode: 'leave',
  restoreMinTokens: 1024,
  cacheDir: '',
  maxSavedCaches: 10,
  maxCacheSizeMb: 0,
  forkCacheMode: 'ask'
}

function clean(input: unknown): ContextPrefs {
  const value = (input ?? {}) as Partial<ContextPrefs>
  const cap = typeof value.memoryCap === 'number' && Number.isFinite(value.memoryCap) ? value.memoryCap : DEFAULTS.memoryCap
  const maxSaved = typeof value.maxSavedCaches === 'number' && Number.isFinite(value.maxSavedCaches) ? value.maxSavedCaches : DEFAULTS.maxSavedCaches
  const maxMb = typeof value.maxCacheSizeMb === 'number' && Number.isFinite(value.maxCacheSizeMb) ? value.maxCacheSizeMb : DEFAULTS.maxCacheSizeMb
  const links = typeof value.linksPerMessage === 'number' && Number.isFinite(value.linksPerMessage) && value.linksPerMessage >= 0 ? value.linksPerMessage : DEFAULTS.linksPerMessage
  const depth = typeof value.hydrateDepth === 'number' && Number.isFinite(value.hydrateDepth) && value.hydrateDepth >= 0 ? value.hydrateDepth : DEFAULTS.hydrateDepth
  const dir = typeof value.cacheDir === 'string' ? value.cacheDir.trim() : DEFAULTS.cacheDir
  const minRestore = typeof value.restoreMinTokens === 'number' && Number.isFinite(value.restoreMinTokens) && value.restoreMinTokens >= 0 ? value.restoreMinTokens : DEFAULTS.restoreMinTokens
  const forkMode = value.forkCacheMode === 'reuse' || value.forkCacheMode === 'copy' || value.forkCacheMode === 'ask' ? value.forkCacheMode : DEFAULTS.forkCacheMode
  return {
    memoryCap: Math.round(Math.min(16000, Math.max(200, cap))),
    linksPerMessage: links,
    hydrateDepth: depth,
    saveMode: CACHE_SAVE_MODES.includes(value.saveMode as CacheSaveMode) ? (value.saveMode as CacheSaveMode) : DEFAULTS.saveMode,
    restoreMinTokens: Math.round(minRestore),
    cacheDir: dir,
    maxSavedCaches: Math.round(Math.min(100, Math.max(1, maxSaved))),
    maxCacheSizeMb: Math.round(Math.min(1024 * 1024, Math.max(0, maxMb))),
    forkCacheMode: forkMode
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
