import { COLLISION_CHUNK, type TileChunk } from '@shared/mapLayers'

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
}

const id = (layer: string, key: string) => `${layer}|${key}`

/**
 * The pictures far chunks are drawn as, per layer and chunk: made from a chunk while it is held, then shown without it,
 * so a map seen from afar needs none of its tiles held. Only the chunks in view keep a picture, and each is about its
 * size on screen, so what they hold follows the screen, not the map.
 */
export class ChunkPictures {
  private pictures = new Map<string, ChunkPicture>()
  private listeners = new Set<() => void>()
  private version = 0
  private telling = false

  constructor(private readonly maxOffscreen = 64) {}

  /** Changes whenever a picture is made, shrunk, marked stale or let go. */
  get changes(): number {
    return this.version
  }

  /** Calls `changed` whenever the pictures change; returns how to stop. */
  listen(changed: () => void): () => void {
    this.listeners.add(changed)
    return () => this.listeners.delete(changed)
  }

  /** Tells the listeners once, after everything changing now has changed. */
  private touched(): void {
    this.version++
    if (this.telling) return
    this.telling = true
    queueMicrotask(() => {
      this.telling = false
      for (const changed of [...this.listeners]) changed()
    })
  }

  /** A layer's chunk's picture, whatever its size or age; null before one is made. */
  find(layer: string, key: string): ChunkPicture | null {
    const k = id(layer, key)
    const pic = this.pictures.get(k) ?? null
    if (pic) {
      this.pictures.delete(k)
      this.pictures.set(k, pic)
    }
    return pic
  }

  /** Whether a layer's chunk has a picture good for `size`: as big or bigger, whole, and not changed since. */
  covers(layer: string, key: string, size: number): boolean {
    const picture = this.find(layer, key)
    return Boolean(picture && !picture.stale && !picture.missing && picture.size >= size)
  }

  /** Whether a layer's chunk needs drawing again for `size`, from what is now `stamp` drawn with `from`. */
  wants(layer: string, key: string, size: number, stamp: number, from: object): boolean {
    const picture = this.find(layer, key)
    return !picture || picture.stale || picture.stamp !== stamp || picture.from !== from || picture.size < size
  }

  /**
   * Draws a chunk's picture at `size` pixels a side of a whole chunk, `draw` drawing it in map pixels and saying whether
   * it had every picture it needed; it replaces any other.
   */
  make(layer: string, chunk: TileChunk, tile: { w: number; h: number }, size: number, stamp: number, from: object, draw: (g: CanvasRenderingContext2D) => boolean): ChunkPicture {
    const scale = size / (COLLISION_CHUNK * Math.max(tile.w, tile.h, 1))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.ceil(chunk.columns * tile.w * scale))
    canvas.height = Math.max(1, Math.ceil(chunk.rows * tile.h * scale))
    const g = canvas.getContext('2d')
    if (!g) throw new Error('This window cannot draw map pictures.')
    g.imageSmoothingEnabled = true
    g.imageSmoothingQuality = 'medium'
    g.scale(scale, scale)
    const picture = { canvas, size, stamp, from, missing: !draw(g), stale: false }
    this.pictures.set(id(layer, chunk.key), picture)
    this.touched()
    return picture
  }

  /** Makes a picture bigger than `size` smaller, from itself (nothing is read again). */
  shrink(layer: string, key: string, size: number): void {
    const picture = this.find(layer, key)
    if (!picture || picture.size <= size) return
    const scale = size / picture.size
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.ceil(picture.canvas.width * scale))
    canvas.height = Math.max(1, Math.ceil(picture.canvas.height * scale))
    const g = canvas.getContext('2d')
    if (!g) throw new Error('This window cannot draw map pictures.')
    g.imageSmoothingEnabled = true
    g.drawImage(picture.canvas, 0, 0, canvas.width, canvas.height)
    this.pictures.set(id(layer, key), { ...picture, canvas, size })
    this.touched()
  }

  /** Marks the pictures of these chunks (per layer) stale, as they changed in their store: they show until drawn again. */
  markStale(chunks: Readonly<Record<string, readonly string[]>>): void {
    let any = false
    for (const [layer, keys] of Object.entries(chunks)) {
      for (const key of keys) {
        const picture = this.find(layer, key)
        if (!picture || picture.stale) continue
        this.pictures.set(id(layer, key), { ...picture, stale: true })
        any = true
      }
    }
    if (any) this.touched()
  }

  /** Keeps all in-view chunk pictures for `layer` plus up to `maxOffscreen` most-recently-used off-screen ones. */
  keepOnly(layer: string, keys: ReadonlySet<string>): void {
    const offscreen: string[] = []
    for (const at of this.pictures.keys()) {
      const [owner, key] = at.split('|')
      if (owner !== layer || keys.has(key)) continue
      offscreen.push(at)
    }
    const excess = offscreen.length - this.maxOffscreen
    if (excess <= 0) return
    for (let i = 0; i < excess; i++) this.pictures.delete(offscreen[i])
    this.touched()
  }
}
