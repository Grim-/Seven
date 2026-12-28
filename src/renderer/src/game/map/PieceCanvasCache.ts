import type { DrawContext } from './paint'

export interface CachedPiece {
  canvas: HTMLCanvasElement
  tiles: Uint32Array
  draw: DrawContext
  width: number
  height: number
}

/**
 * Bounded LRU cache of rendered full-resolution tile piece bitmaps (32×32 tiles each).
 * Panning a piece off-screen and back blits the cached bitmap immediately instead of redrawing every tile;
 * any edit to a tile in the piece or change to the tileset draw context invalidates only that piece.
 */
export class PieceCanvasCache {
  private readonly entries = new Map<string, CachedPiece>()

  constructor(private readonly maxEntries = 64) {}

  get size(): number {
    return this.entries.size
  }

  /** Returns the cached canvas if it matches the exact piece tiles, dimensions, and draw context; else null. */
  get(key: string, tiles: Uint32Array, draw: DrawContext, width: number, height: number): HTMLCanvasElement | null {
    const entry = this.entries.get(key)
    if (!entry) return null
    if (
      entry.draw !== draw ||
      entry.width !== width ||
      entry.height !== height ||
      entry.tiles.length !== tiles.length ||
      !entry.tiles.every((gid, i) => gid === tiles[i])
    ) {
      return null
    }
    // Refresh recency (Map iteration order is insertion order).
    this.entries.delete(key)
    this.entries.set(key, entry)
    return entry.canvas
  }

  /** Stores a rendered piece canvas under `key`, evicting the least recently used entry if over budget. */
  put(key: string, canvas: HTMLCanvasElement, tiles: Uint32Array, draw: DrawContext): void {
    this.entries.delete(key)
    this.entries.set(key, { canvas, tiles, draw, width: canvas.width, height: canvas.height })
    while (this.entries.size > this.maxEntries) {
      const oldest = this.entries.keys().next().value
      if (oldest === undefined) break
      this.entries.delete(oldest)
    }
  }

  clear(): void {
    this.entries.clear()
  }
}
