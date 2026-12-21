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
  /** Token position at the end of each history item, so a matching prefix knows how much it is worth. */
  boundaries: number[]
  tokens: number | null
  savedAt: number
  encrypted: boolean
  /** Stable fingerprint of (stateKey + frozen systemPrompt + tools) for cross-chat foundation prefix reuse. */
  prefixKey?: string
  /** True when this cache holds only the 0-turn frozen system prompt + tools (restorable even on non-trimmable models). */
  isPurePrefix?: boolean
  /** Optional parent session ID when a forked chat reuses another chat's saved `.bin` cache. */
  sharedFromSessionId?: string
}

export interface CacheFileRecord {
  sessionId: string
  binPath: string
  metaPath: string
  sizeBytes: number
  meta: CacheMeta | null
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

/**
 * Token position at the end of each history item. The server reports the token count of the whole state and
 * nothing finer, so the positions are shared out by each item's measured share of the text and anchored on
 * that real total: the last boundary is exact, the ones between it are proportional.
 */
export function boundariesOf(history: ChatHistoryItem[], total: number | null, count: (text: string) => number): number[] {
  const sizes = history.map((item) => count(JSON.stringify(item)))
  const sum = sizes.reduce((a, b) => a + b, 0)
  const out: number[] = []
  let running = 0
  for (let i = 0; i < sizes.length; i++) {
    running += sizes[i]
    out.push(total !== null && sum > 0 ? Math.round((running / sum) * total) : running)
  }
  return out
}

export interface CacheMatchDetail {
  kind: SavedCacheMatch
  /** Tokens of the saved state the model can keep for the chat as it stands. */
  reusable: number
  /** Tokens the saved state holds in all. */
  total: number
  /** The saved state runs past the chat as it stands, so the model must cut back to where they part. */
  cut: boolean
}

/**
 * How much of a saved cache is worth restoring. Restoring a multi-gigabyte state the model then throws away
 * is slower than reading the prompt again, so the decision needs a token count, not just "it matches".
 */
export function matchDetail(meta: CacheMeta | null, stateKey: string | null, history: ChatHistoryItem[] | null): CacheMatchDetail {
  const kind = matchSavedCache(meta, stateKey, history)
  const total = meta?.tokens ?? 0
  if (!meta || !history?.length || (kind !== 'exact' && kind !== 'prefix')) return { kind, reusable: 0, total, cut: false }
  if (kind === 'exact') return { kind, reusable: total, total, cut: false }
  const current = prefixHashesOf(history)
  let shared = 0
  for (let i = 0; i < Math.min(current.length, meta.prefixHashes.length); i++) {
    if (current[i] !== meta.prefixHashes[i]) break
    shared = i + 1
  }
  if (!shared) return { kind, reusable: 0, total, cut: false }
  if (shared >= meta.prefixHashes.length) return { kind, reusable: total, total, cut: false }
  const at = meta.boundaries[shared - 1]
  return { kind, reusable: typeof at === 'number' && Number.isFinite(at) ? at : 0, total, cut: true }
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
  constructor(private sessionTitleOf: (sessionId: string) => string) {}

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
        boundaries: Array.isArray(raw.boundaries) ? raw.boundaries.filter((n): n is number => typeof n === 'number' && Number.isFinite(n)) : [],
        tokens: typeof raw.tokens === 'number' && Number.isFinite(raw.tokens) ? raw.tokens : null,
        savedAt: typeof raw.savedAt === 'number' && Number.isFinite(raw.savedAt) ? raw.savedAt : Date.now(),
        encrypted: typeof raw.encrypted === 'boolean' ? raw.encrypted : secure.enabled,
        ...(typeof raw.prefixKey === 'string' && raw.prefixKey ? { prefixKey: raw.prefixKey } : {}),
        ...(raw.isPurePrefix === true ? { isPurePrefix: true } : {}),
        ...(typeof raw.sharedFromSessionId === 'string' && raw.sharedFromSessionId ? { sharedFromSessionId: raw.sharedFromSessionId } : {})
      }
    } catch (err) {
      noteFailure(err, 'cache', 'Could not read saved cache metadata')
      return null
    }
  }

  private inspectFile(sessionId: string, binPath: string): CacheFileRecord | null {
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
    return { sessionId, binPath, metaPath, sizeBytes, meta }
  }

  find(sessionId: string): CacheFileRecord | null {
    return this.inspectFile(sessionId, this.binPathFor(sessionId))
  }

  /**
   * Finds a saved non-incognito `.bin` whose frozen `(stateKey, systemPrompt, tools)` prefix matches `prefixKey`.
   * Prefers pure 0-turn foundation caches (`isPurePrefix: true`, safe even on hybrid/SWA/recurrent models);
   * when `!pureOnly`, falls back to the smallest matching chat cache so restore is fast.
   */
  findByPrefix(
    prefixKey: string,
    stateKey: string,
    opts: { pureOnly: boolean; minTokens: number; excludeSessionId?: string }
  ): CacheFileRecord | null {
    if (!prefixKey || !stateKey) return null
    const candidates = this.listRecords().filter((rec) => {
      const m = rec.meta
      if (!m || m.key !== stateKey || m.prefixKey !== prefixKey) return false
      if (opts.excludeSessionId && rec.sessionId === opts.excludeSessionId) return false
      if (opts.pureOnly && !m.isPurePrefix) return false
      const reusable = m.isPurePrefix ? (m.tokens ?? 0) : (m.boundaries[0] ?? m.tokens ?? 0)
      return reusable >= opts.minTokens
    })
    if (!candidates.length) return null
    candidates.sort((a, b) => {
      const aPure = a.meta?.isPurePrefix ? 0 : 1
      const bPure = b.meta?.isPurePrefix ? 0 : 1
      if (aPure !== bPure) return aPure - bPure
      return a.sizeBytes - b.sizeBytes
    })
    return candidates[0]
  }

  /** Duplicates a saved `.bin` cache + metadata under a forked session ID so the fork stays independent if the parent is deleted. */
  copyCache(fromSessionId: string, toSessionId: string, toTitle: string): boolean {
    const src = this.find(fromSessionId)
    if (!src || !src.meta) return false
    const dstBin = this.binPathFor(toSessionId)
    fs.mkdirSync(path.dirname(dstBin), { recursive: true })
    fs.copyFileSync(src.binPath, dstBin)
    this.writeMeta(dstBin, {
      ...src.meta,
      sessionId: toSessionId,
      sessionTitle: toTitle,
      savedAt: Date.now()
    })
    return true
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
    return removed
  }

  listRecords(): CacheFileRecord[] {
    const bySession = new Map<string, CacheFileRecord>()
    const dir = this.storageDir()
    if (fs.existsSync(dir)) {
      try {
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
          if (!entry.isFile() || !entry.name.endsWith('.bin')) continue
          const binPath = path.join(dir, entry.name)
          const stem = entry.name.slice(0, -4)
          const rec = this.inspectFile(stem, binPath)
          if (rec) {
            const sid = rec.meta?.sessionId || stem
            bySession.set(sid, { ...rec, sessionId: sid })
          }
        }
      } catch (err) {
        noteFailure(err, 'cache', 'Could not scan the context cache folder')
      }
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
      const detail = matchDetail(rec.meta, stateKey, history)
      entry.match = detail.kind
      entry.reusableTokens = detail.reusable
      entry.cut = detail.cut
    }
    return entry
  }

  prune(): number {
    const prefs = contextPrefs.get()
    const records = this.listRecords()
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

  clearAll(): number {
    const records = this.listRecords()
    let removed = 0
    for (const rec of records) {
      removePath(rec.binPath)
      removePath(rec.metaPath)
      removed++
    }
    return removed
  }
}
