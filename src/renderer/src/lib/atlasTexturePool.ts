/**
 * Bounded, reference-counted LRU texture pool for sprite sheets and map tilesets.
 * Active views hold a lease on the textures they display; idle sheets are evicted LRU
 * once decoded RGBA bytes exceed the configured memory budget.
 */

interface PoolEntry {
  url: string
  img: HTMLImageElement
  bytes: number
  refCount: number
  lastUsed: number
  loaded: boolean
  failed: boolean
  listeners: Set<(img: HTMLImageElement) => void>
  errorListeners: Set<() => void>
}

const DEFAULT_BUDGET_BYTES = 192 * 1024 * 1024 // 192 MB decoded RGBA ceiling
let budgetBytes = DEFAULT_BUDGET_BYTES
let clock = 0
let totalBytes = 0

const entries = new Map<string, PoolEntry>()
const subscribers = new Set<() => void>()

function notify(): void {
  for (const fn of subscribers) fn()
}

function evictIdle(): void {
  if (totalBytes <= budgetBytes) return
  const idle: PoolEntry[] = []
  for (const e of entries.values()) {
    if (e.refCount <= 0) idle.push(e)
  }
  idle.sort((a, b) => a.lastUsed - b.lastUsed)
  for (const e of idle) {
    if (totalBytes <= budgetBytes) break
    entries.delete(e.url)
    totalBytes = Math.max(0, totalBytes - e.bytes)
    e.listeners.clear()
    e.errorListeners.clear()
    e.img.src = ''
  }
  notify()
}

export function setAtlasTextureBudgetMb(mb: number): void {
  budgetBytes = Math.max(32, Math.min(2048, Math.round(mb))) * 1024 * 1024
  evictIdle()
}

export function getAtlasTextureBudgetMb(): number {
  return Math.round(budgetBytes / (1024 * 1024))
}

export function getAtlasTexturePoolBytes(): number {
  return totalBytes
}

export function getAtlasTexturePoolCounts(): { total: number; active: number; idle: number } {
  let active = 0
  let idle = 0
  for (const e of entries.values()) {
    if (e.refCount > 0) active++
    else idle++
  }
  return { total: entries.size, active, idle }
}

export function subscribeAtlasTexturePool(listener: () => void): () => void {
  subscribers.add(listener)
  return () => subscribers.delete(listener)
}

/** Evicts one specific texture URL immediately (e.g. after the user updates a sheet's source artwork). */
export function invalidateAtlasImage(url: string): void {
  const e = entries.get(url)
  if (!e) return
  entries.delete(url)
  totalBytes = Math.max(0, totalBytes - e.bytes)
  e.listeners.clear()
  e.img.src = ''
  notify()
}

/** Releases all currently unreferenced (idle) textures immediately. */
export function clearIdleAtlasTextures(): void {
  let changed = false
  for (const [url, e] of entries) {
    if (e.refCount <= 0) {
      entries.delete(url)
      totalBytes = Math.max(0, totalBytes - e.bytes)
      e.listeners.clear()
      e.img.src = ''
      changed = true
    }
  }
  if (changed) notify()
}

/**
 * Acquires a ref-counted lease on a decoded `HTMLImageElement` for `url`.
 * Returns a `release()` function — always call it in `useEffect` cleanup.
 */
export function acquireAtlasImage(
  url: string,
  onLoad: (img: HTMLImageElement) => void,
  onError?: () => void
): () => void {
  if (!url) return () => undefined

  let entry = entries.get(url)
  if (entry) {
    entry.refCount++
    entry.lastUsed = ++clock
  } else {
    const img = new Image()
    entry = {
      url,
      img,
      bytes: 0,
      refCount: 1,
      lastUsed: ++clock,
      loaded: false,
      failed: false,
      listeners: new Set(),
      errorListeners: new Set()
    }
    entries.set(url, entry)
    const target = entry
    img.addEventListener(
      'load',
      () => {
        if (entries.get(url) !== target) return
        target.loaded = img.naturalWidth > 0
        if (target.loaded) {
          target.bytes = img.naturalWidth * img.naturalHeight * 4
          totalBytes += target.bytes
          for (const cb of target.listeners) cb(img)
          target.listeners.clear()
          target.errorListeners.clear()
          evictIdle()
          notify()
        }
      },
      { once: true }
    )
    img.addEventListener(
      'error',
      () => {
        if (entries.get(url) !== target) return
        target.failed = true
        for (const cb of target.errorListeners) cb()
        target.listeners.clear()
        target.errorListeners.clear()
        if (target.refCount <= 0) entries.delete(url)
      },
      { once: true }
    )
    img.src = url
  }

  if (entry.loaded && entry.img.naturalWidth > 0) {
    onLoad(entry.img)
  } else if (entry.failed) {
    onError?.()
  } else {
    entry.listeners.add(onLoad)
    if (onError) entry.errorListeners.add(onError)
  }

  let released = false
  const held = entry
  return () => {
    if (released) return
    released = true
    held.listeners.delete(onLoad)
    if (onError) held.errorListeners.delete(onError)
    held.refCount = Math.max(0, held.refCount - 1)
    held.lastUsed = ++clock
    if (held.failed && held.refCount <= 0 && entries.get(url) === held) {
      entries.delete(url)
    } else if (totalBytes > budgetBytes) {
      evictIdle()
    }
  }
}
