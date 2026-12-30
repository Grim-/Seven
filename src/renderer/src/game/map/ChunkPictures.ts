import { readChunkKey, type TileChunk } from '@shared/mapLayers/chunk'
import { chunkDistanceSq, mapResidencyBudget, type MapResidencyBudget } from '@shared/mapLayers/chunkPriority'
import { chunkPictureBox } from '@shared/mapLayers/detail'

/** One chunk of a layer drawn as one small picture, for drawing it from afar. */
export interface ChunkPicture {
  canvas: HTMLCanvasElement
  /** Its size: pixels a side of a whole chunk. */
  size: number
  /** What the chunk was drawn from (its read or edit count), so a chunk changed since is drawn again. */
  stamp: number
  /** What it was drawn with (the tile pictures at hand), so it is drawn again once they change. */
  from: object
  /** It was drawn before some of its tiles' pictures loaded. */
  missing: boolean
  /** The chunk changed in its store since it was drawn: it is still shown until drawn again. */
  stale: boolean
  /** The tiles it shows, row by row, when it was made knowing them (`PictureTiles`): only those that change are drawn again. */
  tiles?: Uint32Array
}

/** A chunk's tiles, for drawing again only the part of its picture that changed. */
export interface PictureTiles {
  /** Its tiles now, row by row. */
  read(): Uint32Array
  /** How many squares past its own a tile's picture can reach. */
  reach: number
}

/** Part of a chunk, in tiles from its top-left. */
interface ChunkPart {
  column: number
  row: number
  columns: number
  rows: number
}

/** `part` with `by` more tiles each way, inside its chunk. */
function widened(part: ChunkPart, by: number, chunk: TileChunk): ChunkPart {
  const column = Math.max(0, part.column - by)
  const row = Math.max(0, part.row - by)
  return {
    column,
    row,
    columns: Math.min(chunk.columns, part.column + part.columns + by) - column,
    rows: Math.min(chunk.rows, part.row + part.rows + by) - row
  }
}

/** The first tiles from `row` down that differ, no more than `ROWS_AT_A_TIME` rows of them; null when none do. */
function nextChanged(was: Uint32Array, now: Uint32Array, chunk: TileChunk, row: number): ChunkPart | null {
  let top = -1
  let bottom = 0
  let left = chunk.columns
  let right = 0
  for (let r = row; r < chunk.rows && (top < 0 || r < top + ROWS_AT_A_TIME); r++) {
    for (let c = 0; c < chunk.columns; c++) {
      const i = r * chunk.columns + c
      if (was[i] === now[i]) continue
      if (top < 0) top = r
      bottom = r
      left = Math.min(left, c)
      right = Math.max(right, c)
    }
  }
  return top < 0 ? null : { column: left, row: top, columns: right - left + 1, rows: bottom - top + 1 }
}

const id = (layer: string, key: string) => `${layer}|${key}`

/** What pictures out of view may take up: how many, and how much memory. */
export type PictureBudget = Pick<MapResidencyBudget, 'maxOffscreenPictures' | 'maxOffscreenPictureBytes'>

/** Rows of tiles drawn at a time, so a chunk's picture never holds up a frame: whole rows, in order, so tiles taller or wider than the grid overlap as when it is drawn at once. */
const ROWS_AT_A_TIME = 8

const BYTES_A_PIXEL = 4
const bytesOf = (canvas: { width: number; height: number }): number => canvas.width * canvas.height * BYTES_A_PIXEL

/** What a chunk is drawn with: `look`, when it has one, is what of it a picture made elsewhere (its saved one) was drawn with too. */
type DrawnFrom = object & { look?: object }

/** Whether a picture was drawn with what `from` draws with now. */
const drawnWith = (picture: ChunkPicture, from: DrawnFrom): boolean => picture.from === from || (from.look !== undefined && picture.from === from.look)

/**
 * The pictures far chunks are drawn as, per layer and chunk: made once from a chunk while it is held, big enough for
 * every zoom they are shown at, then shown without it, so a map seen from afar needs none of its tiles held. Supports per-chunk change subscriptions so off-screen bakes
 * wake zero on-screen components, and evicts excess off-screen canvases **farthest from the viewport center first**
 * across all layers of the map (never evicting Ring 1 right next to the viewport when Ring N finishes warming).
 */
export class ChunkPictures {
  private pictures = new Map<string, ChunkPicture>()
  private listeners = new Set<() => void>()
  private chunkListeners = new Map<string, Set<() => void>>()
  private chunkVersions = new Map<string, number>()
  private inViewByLayer = new Map<string, ReadonlySet<string>>()
  private center: { col: number; row: number } | null = null
  private version = 0
  private telling = false
  private pendingKeys = new Set<string>()
  private pendingAll = false

  constructor(private budget: PictureBudget = mapResidencyBudget(1)) {}

  /** Updates the map-wide off-screen picture budget (driven by `GameplaySettings.chunkRing`). */
  setBudget(budget: PictureBudget): void {
    if (budget.maxOffscreenPictures === this.budget.maxOffscreenPictures && budget.maxOffscreenPictureBytes === this.budget.maxOffscreenPictureBytes) return
    this.budget = budget
    this.evictOffscreen()
  }

  /** Updates the viewport center in chunk coordinates so eviction drops farthest off-screen pictures first. */
  setViewportCenter(col: number, row: number): void {
    this.center = { col, row }
  }

  /** Number of cached chunk pictures across all layers. */
  get size(): number {
    return this.pictures.size
  }

  /** Changes whenever any picture is made, marked stale or let go. */
  get changes(): number {
    return this.version
  }

  /** Per-chunk revision number for `useSyncExternalStore` alongside `listenChunk`. */
  chunkVersion(layer: string, key: string): number {
    return this.chunkVersions.get(id(layer, key)) ?? 0
  }

  /** Calls `changed` whenever any picture changes; returns how to stop. */
  listen(changed: () => void): () => void {
    this.listeners.add(changed)
    return () => this.listeners.delete(changed)
  }

  /** Calls `changed` only when `(layer, key)` changes (made, marked stale, evicted, or cleared). */
  listenChunk(layer: string, key: string, changed: () => void): () => void {
    const k = id(layer, key)
    let set = this.chunkListeners.get(k)
    if (!set) {
      set = new Set()
      this.chunkListeners.set(k, set)
    }
    set.add(changed)
    return () => {
      set?.delete(changed)
      if (set && set.size === 0) this.chunkListeners.delete(k)
    }
  }

  /** Tells affected listeners once, after everything changing now has changed. */
  private touched(keys?: Iterable<string>, all = false): void {
    this.version++
    if (all) {
      this.pendingAll = true
      for (const k of this.chunkListeners.keys()) this.chunkVersions.set(k, (this.chunkVersions.get(k) ?? 0) + 1)
    } else if (keys) {
      for (const k of keys) {
        this.pendingKeys.add(k)
        this.chunkVersions.set(k, (this.chunkVersions.get(k) ?? 0) + 1)
      }
    }
    if (this.telling) return
    this.telling = true
    queueMicrotask(() => {
      this.telling = false
      const notifyAll = this.pendingAll
      const changedKeys = [...this.pendingKeys]
      this.pendingAll = false
      this.pendingKeys.clear()
      for (const changed of [...this.listeners]) changed()
      if (notifyAll) {
        for (const set of [...this.chunkListeners.values()]) for (const fn of [...set]) fn()
      } else {
        for (const k of changedKeys) {
          const set = this.chunkListeners.get(k)
          if (set) for (const fn of [...set]) fn()
        }
      }
    })
  }

  /** A layer's chunk's picture, whatever its age; null before one is made. */
  find(layer: string, key: string): ChunkPicture | null {
    const k = id(layer, key)
    const pic = this.pictures.get(k) ?? null
    if (pic) {
      this.pictures.delete(k)
      this.pictures.set(k, pic)
    }
    return pic
  }

  /** Whether a layer's chunk has a picture to show in its place: whole, and not changed since. */
  covers(layer: string, key: string): boolean {
    const picture = this.find(layer, key)
    return Boolean(picture && !picture.stale && !picture.missing)
  }

  /** Whether a layer's chunk needs drawing again, from what is now `stamp` drawn with `from`. */
  wants(layer: string, key: string, stamp: number, from: DrawnFrom): boolean {
    const picture = this.find(layer, key)
    return !picture || picture.stale || picture.stamp !== stamp || !drawnWith(picture, from)
  }

  /** Keeps a chunk's picture made elsewhere (`draw` puts it on a canvas of its size), as drawn from what is now `stamp` with `from`. */
  place(layer: string, chunk: TileChunk, tile: { w: number; h: number }, stamp: number, from: object, draw: (g: CanvasRenderingContext2D) => void): void {
    const { size, width, height } = chunkPictureBox(chunk, tile)
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const g = canvas.getContext('2d')
    if (!g) throw new Error('This window cannot draw map pictures.')
    draw(g)
    this.put(layer, chunk.key, { canvas, size, stamp, from, missing: false, stale: false })
  }

  /** Takes note of the tiles a picture placed without them shows, now they can be read, so an edit draws again only what it changed. */
  learn(layer: string, key: string, stamp: number, read: () => Uint32Array): void {
    const picture = this.pictures.get(id(layer, key))
    if (picture && !picture.tiles && !picture.stale && picture.stamp === stamp) picture.tiles = read()
  }

  /** Tells whoever shows a chunk to look at it again, though its picture is as it was. */
  nudge(layer: string, key: string): void {
    this.touched([id(layer, key)])
  }

  /** Whether a chunk's picture, made now, would be kept: it is in view, there is room for it, or one further off makes way. */
  keeps(layer: string, chunk: TileChunk, tile: { w: number; h: number }): boolean {
    if (this.inViewByLayer.get(layer)?.has(chunk.key) || this.pictures.has(id(layer, chunk.key))) return true
    const { offscreen, bytes } = this.offscreen()
    const { maxOffscreenPictures, maxOffscreenPictureBytes } = this.budget
    if (offscreen.length < maxOffscreenPictures && bytes + bytesOf(chunkPictureBox(chunk, tile)) <= maxOffscreenPictureBytes) return true
    const away = this.distanceOf(chunk.key)
    return offscreen.some((other) => other.distSq > away)
  }

  /**
   * A chunk's picture to be drawn a few rows of tiles at a time: each call draws the next and says whether more is left.
   * `draw` draws the rows it is given, their top-left at the origin, in map pixels, and says whether it had every
   * picture it needed. Once whole it replaces any other; it stops for good, keeping nothing, when the chunk no longer
   * wants it or `readable` says its tiles can't be read as they were. Given its `tiles`, a picture already made is kept
   * and only what changed in it is drawn again; one let go half way goes on from there the next time.
   */
  bake(
    layer: string,
    chunk: TileChunk,
    tile: { w: number; h: number },
    stamp: number,
    from: DrawnFrom,
    draw: (g: CanvasRenderingContext2D, rows: TileChunk) => boolean,
    readable: () => boolean,
    tiles?: PictureTiles
  ): () => boolean {
    let g: CanvasRenderingContext2D | null = null
    let whole = true
    let done = 0
    let now: Uint32Array | undefined
    const { size, scale, width, height } = chunkPictureBox(chunk, tile)

    /** Draws the next changed part of the picture there is; says whether more is left. */
    const mend = (picture: ChunkPicture, was: Uint32Array, next: Uint32Array, reach: number): boolean => {
      const part = nextChanged(was, next, chunk, 0)
      if (part) {
        const ctx = picture.canvas.getContext('2d')
        if (!ctx) throw new Error('This window cannot draw map pictures.')
        // Everything the changed tiles can reach is cleared, and every tile reaching into that is drawn in it again.
        const cleared = widened(part, reach, chunk)
        const drawn = widened(cleared, reach + 1, chunk)
        const x = Math.floor(cleared.column * tile.w * scale)
        const y = Math.floor(cleared.row * tile.h * scale)
        const w = Math.ceil((cleared.column + cleared.columns) * tile.w * scale) - x
        const h = Math.ceil((cleared.row + cleared.rows) * tile.h * scale) - y
        ctx.save()
        ctx.setTransform(1, 0, 0, 1, 0, 0)
        ctx.beginPath()
        ctx.rect(x, y, w, h)
        ctx.clip()
        ctx.clearRect(x, y, w, h)
        ctx.setTransform(scale, 0, 0, scale, drawn.column * tile.w * scale, drawn.row * tile.h * scale)
        whole = draw(ctx, { ...chunk, column: chunk.column + drawn.column, row: chunk.row + drawn.row, columns: drawn.columns, rows: drawn.rows }) && whole
        ctx.restore()
        const [first, end] = [part.row * chunk.columns, (part.row + part.rows) * chunk.columns]
        was.set(next.subarray(first, end), first)
        if (nextChanged(was, next, chunk, part.row + part.rows)) return true
      }
      const k = id(layer, chunk.key)
      this.pictures.set(k, { ...picture, stamp, from, missing: !whole, stale: false })
      this.touched([k])
      return false
    }

    return () => {
      if (!readable() || !this.wants(layer, chunk.key, stamp, from)) return false
      now ??= tiles?.read()
      const made = this.pictures.get(id(layer, chunk.key))
      if (tiles && now && made?.tiles && drawnWith(made, from) && !made.missing) return mend(made, made.tiles, now, tiles.reach)
      if (!g) {
        const canvas = document.createElement('canvas')
        canvas.width = width
        canvas.height = height
        g = canvas.getContext('2d')
        if (!g) throw new Error('This window cannot draw map pictures.')
        g.imageSmoothingEnabled = true
        g.imageSmoothingQuality = 'medium'
        g.scale(scale, scale)
      }
      const rows = Math.min(ROWS_AT_A_TIME, chunk.rows - done)
      g.save()
      g.translate(0, done * tile.h)
      whole = draw(g, { ...chunk, row: chunk.row + done, rows }) && whole
      g.restore()
      done += rows
      if (done < chunk.rows) return true
      this.put(layer, chunk.key, { canvas: g.canvas, size, stamp, from, missing: !whole, stale: false, tiles: now })
      return false
    }
  }

  private put(layer: string, key: string, picture: ChunkPicture): void {
    const k = id(layer, key)
    const prev = this.pictures.get(k)
    if (prev) {
      prev.canvas.width = 0
      prev.canvas.height = 0
      this.pictures.delete(k)
    }
    this.pictures.set(k, picture)
    const evicted = this.evictOffscreen(false)
    this.touched([k, ...evicted])
  }

  /** Marks the pictures of these chunks (per layer) stale, as they changed in their store: they show until drawn again. */
  markStale(chunks: Readonly<Record<string, readonly string[]>>): void {
    const changed: string[] = []
    for (const [layer, keys] of Object.entries(chunks)) {
      for (const key of keys) {
        const picture = this.find(layer, key)
        if (!picture || picture.stale) continue
        const k = id(layer, key)
        this.pictures.set(k, { ...picture, stale: true })
        changed.push(k)
      }
    }
    if (changed.length) this.touched(changed)
  }

  /**
   * Registers the currently visible chunk keys for `layer` (and optional viewport center in chunk coords) and enforces
   * the map-wide budget (count and memory) across all layers — protecting every layer's in-view chunks and evicting the
   * farthest off-screen canvases first (LRU tie-breaker).
   */
  keepOnly(layer: string, keys: ReadonlySet<string>, center?: { col: number; row: number }): void {
    this.inViewByLayer.set(layer, keys)
    if (center) this.center = center
    this.evictOffscreen(true)
  }

  /** Removes a layer's in-view protection when that layer unmounts. */
  dropLayer(layer: string): void {
    if (this.inViewByLayer.delete(layer)) this.evictOffscreen(true)
  }

  /** How far a chunk is from the middle of the view (squared, in chunks); 0 while that isn't known. */
  private distanceOf(key: string): number {
    if (!this.center) return 0
    const at = readChunkKey(key)
    return at ? chunkDistanceSq(at[0], at[1], this.center.col, this.center.row) : Number.POSITIVE_INFINITY
  }

  /** The pictures out of view, least lately used first, and the memory they take. */
  private offscreen(): { offscreen: { fullKey: string; distSq: number; order: number; bytes: number }[]; bytes: number } {
    const offscreen: { fullKey: string; distSq: number; order: number; bytes: number }[] = []
    let total = 0
    let order = 0
    for (const [fullKey, picture] of this.pictures) {
      const sep = fullKey.lastIndexOf('|')
      const owner = sep >= 0 ? fullKey.slice(0, sep) : ''
      const chunkKey = sep >= 0 ? fullKey.slice(sep + 1) : fullKey
      if (this.inViewByLayer.get(owner)?.has(chunkKey)) {
        order++
        continue
      }
      const bytes = bytesOf(picture.canvas)
      offscreen.push({ fullKey, distSq: this.distanceOf(chunkKey), order, bytes })
      total += bytes
      order++
    }
    return { offscreen, bytes: total }
  }

  private evictOffscreen(notify = true): string[] {
    const { offscreen, bytes } = this.offscreen()
    const { maxOffscreenPictures, maxOffscreenPictureBytes } = this.budget
    let count = offscreen.length
    let left = bytes
    if (count <= maxOffscreenPictures && left <= maxOffscreenPictureBytes) return []
    if (this.center) {
      // Evict farthest off-screen pictures first; break equal-distance ties by oldest LRU order.
      offscreen.sort((a, b) => b.distSq - a.distSq || a.order - b.order)
    }
    const evicted: string[] = []
    for (const { fullKey: k, bytes: size } of offscreen) {
      if (count <= maxOffscreenPictures && left <= maxOffscreenPictureBytes) break
      count--
      left -= size
      const pic = this.pictures.get(k)
      if (pic) {
        pic.canvas.width = 0
        pic.canvas.height = 0
      }
      this.pictures.delete(k)
      evicted.push(k)
    }
    if (notify && evicted.length) this.touched(evicted)
    return evicted
  }

  /** Releases all cached chunk canvas bitmaps immediately (called when a map view unmounts). */
  clear(): void {
    if (this.pictures.size === 0) return
    for (const pic of this.pictures.values()) {
      pic.canvas.width = 0
      pic.canvas.height = 0
    }
    this.pictures.clear()
    this.inViewByLayer.clear()
    this.touched(undefined, true)
  }
}
