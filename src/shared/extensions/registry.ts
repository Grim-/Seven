export interface RegisteredExtension {
  readonly id: string
  readonly order?: number
}

interface StoredEntry<T extends RegisteredExtension> {
  item: T
  ownerId: string | null
}

/**
 * Generic, domain-agnostic extension registry supporting both build-time drop-in files
 * (`import.meta.glob`) and post-build runtime extensions (with clean per-owner unregister/reload).
 */
export class ExtensionRegistry<T extends RegisteredExtension> {
  readonly name: string
  private readonly entries = new Map<string, StoredEntry<T>>()
  private readonly listeners = new Set<() => void>()
  private snapshotCache: readonly T[] = []

  constructor(name: string) {
    this.name = name
  }

  register(item: T, ownerId: string | null = null): () => void {
    this.entries.set(item.id, { item, ownerId })
    this.rebuild()
    return () => {
      const cur = this.entries.get(item.id)
      if (cur && cur.item === item) {
        this.entries.delete(item.id)
        this.rebuild()
      }
    }
  }

  unregister(id: string): boolean {
    if (!this.entries.delete(id)) return false
    this.rebuild()
    return true
  }

  unregisterByOwner(ownerId: string): number {
    let removed = 0
    for (const [id, entry] of this.entries.entries()) {
      if (entry.ownerId === ownerId) {
        this.entries.delete(id)
        removed++
      }
    }
    if (removed > 0) this.rebuild()
    return removed
  }

  get(id: string): T | undefined {
    return this.entries.get(id)?.item
  }

  has(id: string): boolean {
    return this.entries.has(id)
  }

  /** Who registered `id` (null when registered without an owner, undefined when not registered). */
  ownerOf(id: string): string | null | undefined {
    return this.entries.get(id)?.ownerId
  }

  list(): readonly T[] {
    return this.snapshotCache
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  private rebuild(): void {
    this.snapshotCache = [...this.entries.values()]
      .map((e) => e.item)
      .sort((a, b) => (a.order ?? 100) - (b.order ?? 100) || a.id.localeCompare(b.id))
    for (const fn of this.listeners) fn()
  }
}
