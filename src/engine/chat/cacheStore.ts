import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import type { SavedCacheEntry, SavedCacheMatch } from '@shared/types'
import type { ChatHistoryItem } from './items'
import { readText, removePath, writeText } from '../util/fs'
import { secure } from '../util/secure'
import { noteFailure } from '../util/report'
import { contextPrefs, defaultCacheDir, resolvedCacheDir } from './prefs'

export interface CacheMeta {
  version: number
  sessionId: string
  sessionTitle: string
  modelId: string
  modelName: string
  key: string
  history: string
  prefixHashes: string[]
  tokens: number | null
  savedAt: number
  encrypted: boolean
}

export interface CacheFileRecord {
  sessionId: string
  binPath: string
  metaPath: string
  sizeBytes: number
  meta: CacheMeta | null
  legacy: boolean
}

export function hashHistory(history: ChatHistoryItem[]): string {
  return crypto.createHash('sha1').update(JSON.stringify(history)).digest('hex')
}

/**
 * Computes cumulative SHA-1 hashes for every prefix length 1..N of `history`.
 * Enables prefix/superset cache restoration after rewinding or advancing turns.
 */
export function prefixHashesOf(history: ChatHistoryItem[]): string[] {
  const out: string[] = []
  for (let i = 1; i <= history.length; i++) {
    out.push(hashHistory(history.slice(0, i)))
  }
  return out
}

export function matchSavedCache(
  meta: CacheMeta | null,
  stateKey: string | null,
  history: ChatHistoryItem[] | null
): SavedCacheMatch {
  if (!meta) return 'none'
  if (!stateKey || meta.key !== stateKey) return 'model-mismatch'
  if (!history || !history.length) return 'stale'
  const currentHash = hashHistory(history)
  if (meta.history === currentHash) return 'exact'
  const currentPrefixes = prefixHashesOf(history)
  // Saved cache is a prefix of the current chat (e.g. user sent more turns since saving)
  if (currentPrefixes.includes(meta.history)) return 'prefix'
  // Current chat is a prefix of the saved cache (e.g. user rewound after saving)
  if (Array.isArray(meta.prefixHashes) && meta.prefixHashes.includes(currentHash)) return 'prefix'
  // Or they share at least the frozen system prompt + first turn prefix
  if (Array.isArray(meta.prefixHashes) && meta.prefixHashes.length > 0 && currentPrefixes.length > 0) {
    if (meta.prefixHashes[0] === currentPrefixes[0]) return 'prefix'
  }
  return 'stale'
}

export function safeSessionKey(sessionId: string): string {
  return sessionId.replace(/[^a-zA-Z0-9_-]/g, '_')
}

export class ContextCacheStore {
  constructor(private legacyStateFile: (sessionId: string) => string | null, private sessionTitleOf: (sessionId: string) => string) {}

  storageDir(): string {
    return resolvedCacheDir(contextPrefs.get())
  }

  defaultDir(): string {
    return defaultCacheDir()
  }

  binPathFor(sessionId: string): string {
    return path.join(this.storageDir(), `${safeSessionKey(sessionId)}.bin`)
  }

  metaPathFor(binPath: string): string {
    return `${binPath}.json`
  }

  private readMeta(metaPath: string, fallbackSessionId: string): CacheMeta | null {
    if (!fs.existsSync(metaPath)) return null
    try {
      const raw = JSON.parse(readText(metaPath)) as Partial<CacheMeta>
      if (typeof raw.key !== 'string' || typeof raw.history !== 'string') return null
      return {
        version: typeof raw.version === 'number' ? raw.version : 1,
        sessionId: typeof raw.sessionId === 'string' ? raw.sessionId : fallbackSessionId,
        sessionTitle: typeof raw.sessionTitle === 'string' ? raw.sessionTitle : this.sessionTitleOf(fallbackSessionId),
        modelId: typeof raw.modelId === 'string' ? raw.modelId : '',
        modelName: typeof raw.modelName === 'string' ? raw.modelName : raw.modelId ?? 'Unknown model',
        key: raw.key,
        history: raw.history,
        prefixHashes: Array.isArray(raw.prefixHashes) ? raw.prefixHashes.filter((h): h is string => typeof h === 'string') : [],
        tokens: typeof raw.tokens === 'number' && Number.isFinite(raw.tokens) ? raw.tokens : null,
        savedAt: typeof raw.savedAt === 'number' && Number.isFinite(raw.savedAt) ? raw.savedAt : Date.now(),
        encrypted: typeof raw.encrypted === 'boolean' ? raw.encrypted : secure.enabled
      }
    } catch (err) {
      noteFailure(err, 'cache', 'Could not read saved cache metadata')
      return null
    }
  }

  private inspectFile(sessionId: string, binPath: string, legacy: boolean): CacheFileRecord | null {
    if (!fs.existsSync(binPath)) return null
    let sizeBytes = 0
    try {
      sizeBytes = fs.statSync(binPath).size
    } catch (err) {
      noteFailure(err, 'cache', 'Could not read saved cache file size')
      return null
    }
    const metaPath = this.metaPathFor(binPath)
    const meta = this.readMeta(metaPath, sessionId)
    return { sessionId, binPath, metaPath, sizeBytes, meta, legacy }
  }

  find(sessionId: string): CacheFileRecord | null {
    const primary = this.inspectFile(sessionId, this.binPathFor(sessionId), false)
    if (primary) return primary
    const legacyPath = this.legacyStateFile(sessionId)
    if (legacyPath) return this.inspectFile(sessionId, legacyPath, true)
    return null
  }

  writeMeta(binPath: string, meta: CacheMeta): void {
    writeText(this.metaPathFor(binPath), JSON.stringify(meta, null, 2))
  }

  remove(sessionId: string): boolean {
    let removed = false
    const primaryBin = this.binPathFor(sessionId)
    const primaryMeta = this.metaPathFor(primaryBin)
    if (fs.existsSync(primaryBin) || fs.existsSync(primaryMeta)) {
      removePath(primaryBin)
      removePath(primaryMeta)
      removed = true
    }
    const legacyBin = this.legacyStateFile(sessionId)
    if (legacyBin) {
      const legacyMeta = this.metaPathFor(legacyBin)
      if (fs.existsSync(legacyBin) || fs.existsSync(legacyMeta)) {
        removePath(legacyBin)
        removePath(legacyMeta)
        removed = true
      }
    }
    return removed
  }

  listRecords(knownSessionIds: string[]): CacheFileRecord[] {
    const bySession = new Map<string, CacheFileRecord>()
    const dir = this.storageDir()
    if (fs.existsSync(dir)) {
      try {
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
          if (!entry.isFile() || !entry.name.endsWith('.bin')) continue
          const binPath = path.join(dir, entry.name)
          const stem = entry.name.slice(0, -4)
          const rec = this.inspectFile(stem, binPath, false)
          if (rec) {
            const sid = rec.meta?.sessionId || stem
            bySession.set(sid, { ...rec, sessionId: sid })
          }
        }
      } catch (err) {
        noteFailure(err, 'cache', 'Could not scan the context cache folder')
      }
    }
    for (const sid of knownSessionIds) {
      if (bySession.has(sid)) continue
      const legacyBin = this.legacyStateFile(sid)
      if (!legacyBin) continue
      const rec = this.inspectFile(sid, legacyBin, true)
      if (rec) bySession.set(sid, rec)
    }
    return [...bySession.values()].sort((a, b) => (b.meta?.savedAt ?? 0) - (a.meta?.savedAt ?? 0))
  }

  toEntry(rec: CacheFileRecord, stateKey?: string | null, history?: ChatHistoryItem[] | null): SavedCacheEntry {
    const title = this.sessionTitleOf(rec.sessionId) || rec.meta?.sessionTitle || rec.sessionId
    const entry: SavedCacheEntry = {
      sessionId: rec.sessionId,
      sessionTitle: title,
      filePath: rec.binPath,
      sizeBytes: rec.sizeBytes,
      tokens: rec.meta?.tokens ?? null,
      savedAt: rec.meta?.savedAt ?? 0,
      modelId: rec.meta?.modelId ?? '',
      modelName: rec.meta?.modelName ?? 'Unknown model',
      encrypted: rec.meta?.encrypted ?? false
    }
    if (stateKey !== undefined && history !== undefined) {
      entry.match = matchSavedCache(rec.meta, stateKey, history)
    }
    return entry
  }

  prune(knownSessionIds: string[]): number {
    const prefs = contextPrefs.get()
    const records = this.listRecords(knownSessionIds)
    const maxCount = Math.max(1, prefs.maxSavedCaches)
    const maxBytes = prefs.maxCacheSizeMb > 0 ? prefs.maxCacheSizeMb * 1024 * 1024 : 0
    let removed = 0
    let totalBytes = 0
    for (let i = 0; i < records.length; i++) {
      const rec = records[i]
      const overCount = i >= maxCount
      const overSize = maxBytes > 0 && i > 0 && totalBytes + rec.sizeBytes > maxBytes
      if (overCount || overSize) {
        removePath(rec.binPath)
        removePath(rec.metaPath)
        removed++
      } else {
        totalBytes += rec.sizeBytes
      }
    }
    return removed
  }

  clearAll(knownSessionIds: string[]): number {
    const records = this.listRecords(knownSessionIds)
    let removed = 0
    for (const rec of records) {
      removePath(rec.binPath)
      removePath(rec.metaPath)
      removed++
    }
    return removed
  }
}
