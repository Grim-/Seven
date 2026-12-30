import { tilesetOfTile, type TileLayerData } from '@shared/maps'
import type { TileChunk } from '@shared/mapLayers/chunk'
import type { DrawContext } from './paint'
import { GID_MASK } from '@shared/mapLayers/tileLayers'

/** The tiles of one piece of a layer, row by row, to tell whether what is drawn of it still holds. */
export function tilesOfPiece(layer: TileLayerData, piece: TileChunk, reader: DrawContext['reader']): Uint32Array {
  const out = new Uint32Array(piece.columns * piece.rows)
  for (let r = 0; r < piece.rows; r++) for (let c = 0; c < piece.columns; c++) out[r * piece.columns + c] = reader.tile(layer, piece.column + c, piece.row + r)
  return out
}

/** How many squares past its own a tile's picture can reach, whichever way it is turned. */
export function tileReach({ tilesets, tile }: Pick<DrawContext, 'tilesets' | 'tile'>): number {
  const longest = Math.max(0, ...tilesets.map((t) => Math.max(t.tile.w, t.tile.h)))
  return Math.max(0, Math.ceil(longest / Math.max(1, Math.min(tile.w, tile.h))) - 1)
}

/**
 * Draws one chunk of a tile layer onto `g`, its top-left at the canvas origin, in map pixels (scale `g` to draw it
 * smaller). False when a tile's picture wasn't loaded yet, so it was left out.
 */
export function drawTileChunk(g: CanvasRenderingContext2D, layer: TileLayerData, chunk: TileChunk, ctx: DrawContext): boolean {
  const { w: tileW, h: tileH } = ctx.tile
  let complete = true
  for (let r = chunk.row; r < chunk.row + chunk.rows; r++) {
    for (let c = chunk.column; c < chunk.column + chunk.columns; c++) {
      const gid = ctx.reader.tile(layer, c, r)
      if (!gid) continue
      const id = gid & GID_MASK
      const set = tilesetOfTile(ctx.tilesets, id)
      if (!set) continue
      const img = ctx.image(set.image)
      if (!img) {
        complete = false
        continue
      }
      const local = id - set.first
      const inset = Math.max(0, Math.min(Math.min(set.tile.w, set.tile.h) * 0.25, set.bleedInset ?? 0))
      const sx = set.margin + (local % set.columns) * (set.tile.w + set.spacing) + inset
      const sy = set.margin + Math.floor(local / set.columns) * (set.tile.h + set.spacing) + inset
      const sw = Math.max(1e-3, set.tile.w - inset * 2)
      const sh = Math.max(1e-3, set.tile.h - inset * 2)
      const x = (c - chunk.column) * tileW
      const y = (r - chunk.row) * tileH + tileH - set.tile.h
      if (gid <= GID_MASK) {
        g.drawImage(img, sx, sy, sw, sh, x, y, set.tile.w, set.tile.h)
        continue
      }
      g.save()
      g.translate(x + set.tile.w / 2, y + set.tile.h / 2)
      g.scale((gid >>> 31) & 1 ? -1 : 1, (gid >>> 30) & 1 ? -1 : 1)
      if ((gid >>> 29) & 1) {
        g.rotate(Math.PI / 2)
        g.scale(1, -1)
      }
      g.drawImage(img, sx, sy, sw, sh, -set.tile.w / 2, -set.tile.h / 2, set.tile.w, set.tile.h)
      g.restore()
    }
  }
  return complete
}
