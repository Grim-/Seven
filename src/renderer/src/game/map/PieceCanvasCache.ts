import { COLLISION_CHUNK, VIEW_PIECE, readChunkKey } from '@shared/mapLayers/chunk'
import { mapResidencyBudget } from '@shared/mapLayers/chunkPriority'
import type { DrawContext } from './paint'

/** What a drawn square shows. */
export interface ShownPiece {
  tiles: Uint32Array
  draw: DrawContext
  /** Names the revision of its chunk it was drawn from, so an unchanged one is known without reading its tiles. */
  stamp: string
}

interface KeptPiece extends ShownPiece {
  canvas: HTMLCanvasElement
  bytes: number
  /** Where it is, in squares; null when its key names no place. */
  at: readonly [number, number] | null
}

const PIECES_PER_CHUNK = COLLISION_CHUNK / VIEW_PIECE
const BYTES_A_PIXEL = 4

/** Lets go of a canvas's memory at once, rather than when it is next collected. */
function free(canvas: HTMLCanvasElement): void {
  canvas.width = 0
  canvas.height = 0
}

/**
 * The full-size squares (`32×32` tiles) that went out of view, shared by a map canvas's tile layers so coming back to
 * them draws nothing. A square on screen is never in here (its own canvas is its only copy): it hands its canvas over
 * with `put` as it goes and gets it back with `take`. Past its memory it lets the squares furthest from the middle of
 * the view go first, or the oldest while that isn't known.
 */
export class PieceCanvasCache {
  private readonly kept = new Map<string, KeptPiece>()
  private center: { col: number; row: number } | null = null
  private bytes = 0

  constructor(private maxBytes = mapResidencyBudget(1).maxPieceBytes) {}

  get size(): number {
    return this.kept.size
  }

  /** Changes how much memory the squares kept may take (driven by `GameplaySettings.chunkRing`). */
  setMaxBytes(limit: number): void {
    this.maxBytes = limit
    this.evict()
  }

  /** Says where the middle of the view is, in chunks. */
  setViewportChunkCenter(chunkCol: number, chunkRow: number): void {
    this.center = { col: chunkCol * PIECES_PER_CHUNK, row: chunkRow * PIECES_PER_CHUNK }
  }

  /** Keeps a square going out of view under `"<layer>|<cx>,<cy>"`, taking over its canvas. */
  put(key: string, canvas: HTMLCanvasElement, shown: ShownPiece): void {
    const was = this.kept.get(key)
    if (was) this.drop(key, was, was.canvas !== canvas)
    const bytes = canvas.width * canvas.height * BYTES_A_PIXEL
    this.kept.set(key, { ...shown, canvas, bytes, at: readChunkKey(key.slice(key.lastIndexOf('|') + 1)) })
    this.bytes += bytes
    this.evict()
  }

  /**
   * Gives back a square that still shows what it should, no longer keeping it: the same revision of its chunk, or the
   * same `tiles` (null while they can't be read). One that never will again is let go.
   */
  take(key: string, stamp: string, draw: DrawContext, width: number, height: number, tiles: () => Uint32Array | null): (ShownPiece & { canvas: HTMLCanvasElement }) | null {
    const piece = this.kept.get(key)
    if (!piece) return null
    if (piece.draw !== draw || piece.canvas.width !== width || piece.canvas.height !== height) {
      this.drop(key, piece, true)
      return null
    }
    if (piece.stamp !== stamp) {
      const now = tiles()
      if (!now) return null
      if (now.length !== piece.tiles.length || !now.every((gid, i) => gid === piece.tiles[i])) {
        this.drop(key, piece, true)
        return null
      }
    }
    this.drop(key, piece, false)
    return { canvas: piece.canvas, tiles: piece.tiles, draw, stamp }
  }

  /** Gives a canvas back to the square that handed it over, which is on screen again; false when it was let go meanwhile. */
  takeBack(key: string, canvas: HTMLCanvasElement): boolean {
    const piece = this.kept.get(key)
    if (piece?.canvas !== canvas) return false
    this.drop(key, piece, false)
    return true
  }

  private drop(key: string, piece: KeptPiece, freed: boolean): void {
    this.kept.delete(key)
    this.bytes -= piece.bytes
    if (freed) free(piece.canvas)
  }

  private evict(): void {
    while (this.bytes > this.maxBytes) {
      let furthest: [string, KeptPiece] | null = null
      let most = -1
      for (const entry of this.kept) {
        const distance = this.distanceOf(entry[1])
        if (distance <= most) continue
        most = distance
        furthest = entry
      }
      if (!furthest) return
      this.drop(furthest[0], furthest[1], true)
    }
  }

  private distanceOf({ at }: KeptPiece): number {
    if (!this.center) return 0
    return at ? (at[0] + 0.5 - this.center.col) ** 2 + (at[1] + 0.5 - this.center.row) ** 2 : Number.POSITIVE_INFINITY
  }

  clear(): void {
    for (const [key, piece] of this.kept) this.drop(key, piece, true)
  }
}
