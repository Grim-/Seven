/** Build a lookup Map keyed by `id` from any `{ id: string }` array. */
export function indexById<T extends { id: string }>(list: readonly T[]): Map<string, T> {
  const map = new Map<string, T>()
  for (const item of list) map.set(item.id, item)
  return map
}

/**
 * Bounded LRU map backed by JS Map insertion order (oldest first, most-recent last).
 * Optional `isPinned` prevents active/subscribed entries from being evicted.
 */
export class LruCache<K, V> {
  private readonly map = new Map<K, V>()

  constructor(
    readonly maxUnpinned: number,
    private readonly isPinned?: (key: K) => boolean
  ) {}

  get size(): number {
    return this.map.size
  }

  has(key: K): boolean {
    return this.map.has(key)
  }

  get(key: K): V | undefined {
    if (!this.map.has(key)) return undefined
    const val = this.map.get(key)!
    this.map.delete(key)
    this.map.set(key, val)
    return val
  }

  peek(key: K): V | undefined {
    return this.map.get(key)
  }

  set(key: K, value: V, onEvict?: (key: K, value: V) => void): void {
    this.map.delete(key)
    this.map.set(key, value)
    this.evict(onEvict)
  }

  delete(key: K): boolean {
    return this.map.delete(key)
  }

  keys(): IterableIterator<K> {
    return this.map.keys()
  }

  evict(onEvict?: (key: K, value: V) => void): void {
    let unpinned = 0
    for (const k of this.map.keys()) {
      if (!this.isPinned?.(k)) unpinned++
    }
    if (unpinned <= this.maxUnpinned) return
    for (const k of [...this.map.keys()]) {
      if (unpinned <= this.maxUnpinned) break
      if (this.isPinned?.(k)) continue
      const val = this.map.get(k)!
      this.map.delete(k)
      onEvict?.(k, val)
      unpinned--
    }
  }
}
