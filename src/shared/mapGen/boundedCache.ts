import { isGrid, type Comp, type GraphNodeRun, type GraphRunCache, type GraphValue } from '@shared/graphTypes'

const compBytes = (c: Comp): number => (isGrid(c) ? c.values.byteLength : 8)

/** Approximate typed-array byte footprint of one `GraphValue`. */
export function estimateValueBytes(v: GraphValue | undefined): number {
  if (!v) return 0
  if (v.kind === 'number') return v.lanes.reduce<number>((sum, c) => sum + compBytes(c), 0)
  if (v.kind === 'tile') return compBytes(v.code)
  if (v.kind === 'biome') return compBytes(v.id) + compBytes(v.main)
  if (v.kind === 'map') {
    const m = v.map
    let total = m.tiles.byteLength + m.biome.id.byteLength + m.biome.main.byteLength
    for (const ch of Object.values(m.channels)) total += ch.byteLength
    for (const cat of Object.values(m.categories)) total += cat.byteLength
    for (const col of Object.values(m.collections)) total += col.index.byteLength
    return total
  }
  return 64
}

/** Approximate typed-array byte footprint of one cached node run. */
export function estimateRunBytes(run: GraphNodeRun): number {
  let total = 0
  for (const v of Object.values(run.outputs)) total += estimateValueBytes(v)
  return total
}

/** Conservative pre-run working-set estimate in bytes for a graph at `width × height`. */
export function estimateGraphBytes(width: number, height: number, nodeCount: number): number {
  return Math.max(1, width) * Math.max(1, height) * 4 * Math.max(1, nodeCount) * 3
}

/** Scales `width × height` proportionally to fit inside `maxSide` while preserving aspect ratio. */
export function draftDimensions(width: number, height: number, maxSide: number): { width: number; height: number; scaled: boolean } {
  const longest = Math.max(width, height)
  if (maxSide <= 0 || longest <= maxSide) return { width, height, scaled: false }
  const ratio = maxSide / longest
  return {
    width: Math.max(8, Math.round(width * ratio)),
    height: Math.max(8, Math.round(height * ratio)),
    scaled: true
  }
}

/**
 * Memory-bounded `GraphRunCache` (`Map<string, GraphNodeRun>`).
 * Tracks typed-array bytes across cached node outputs and evicts oldest entries when `totalBytes`
 * exceeds `budgetBytes`, protecting `keepIds` (such as output and selected nodes).
 */
export class BoundedGraphCache extends Map<string, GraphNodeRun> implements GraphRunCache {
  private readonly sizes = new Map<string, number>()
  private _totalBytes = 0
  budgetBytes: number

  constructor(budgetMb = 128) {
    super()
    this.budgetBytes = Math.max(8, budgetMb) * 1024 * 1024
  }

  get totalBytes(): number {
    return this._totalBytes
  }

  get totalMb(): number {
    return this._totalBytes / (1024 * 1024)
  }

  setBudgetMb(mb: number): void {
    this.budgetBytes = Math.max(8, mb) * 1024 * 1024
  }

  override get(key: string): GraphNodeRun | undefined {
    const hit = super.get(key)
    if (hit !== undefined) {
      // Refresh LRU position
      super.delete(key)
      super.set(key, hit)
    }
    return hit
  }

  override set(key: string, value: GraphNodeRun): this {
    const prev = this.sizes.get(key)
    if (prev !== undefined) this._totalBytes -= prev
    const bytes = estimateRunBytes(value)
    this.sizes.set(key, bytes)
    this._totalBytes += bytes
    super.delete(key)
    super.set(key, value)
    return this
  }

  override delete(key: string): boolean {
    const prev = this.sizes.get(key)
    if (prev !== undefined) {
      this._totalBytes -= prev
      this.sizes.delete(key)
    }
    return super.delete(key)
  }

  override clear(): void {
    this.sizes.clear()
    this._totalBytes = 0
    super.clear()
  }

  /** Drops cached outputs for nodes no longer present in the graph. */
  pruneTo(validIds: ReadonlySet<string>): void {
    for (const id of [...this.keys()]) {
      if (!validIds.has(id)) this.delete(id)
    }
  }

  /** Evicts oldest entries until `totalBytes <= budgetBytes`, sparing `keepIds`. */
  enforceBudget(keepIds?: ReadonlySet<string>): number {
    let evicted = 0
    if (this._totalBytes <= this.budgetBytes) return 0
    for (const id of [...this.keys()]) {
      if (this._totalBytes <= this.budgetBytes) break
      if (keepIds?.has(id)) continue
      this.delete(id)
      evicted++
    }
    return evicted
  }
}

/**
 * What nodes with passes gathered from all of a map (`GatheredCache`), kept across runs of windows of it: after each run
 * only what that run used is kept, so what a changed graph no longer needs is let go.
 */
export class KeptGathered extends Map<string, unknown> {
  private readonly used = new Set<string>()

  override get(key: string): unknown {
    this.used.add(key)
    return super.get(key)
  }

  override has(key: string): boolean {
    this.used.add(key)
    return super.has(key)
  }

  override set(key: string, value: unknown): this {
    this.used.add(key)
    return super.set(key, value)
  }

  /** Lets go of what the run just finished did not use. */
  settle(): void {
    for (const key of [...this.keys()]) if (!this.used.has(key)) this.delete(key)
    this.used.clear()
  }
}
