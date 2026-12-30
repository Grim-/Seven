import type { Tileset } from '@shared/maps'

/** Draws one of a tileset's tiles from its loaded picture into a box, its pixels kept crisp. */
export function drawTilesetTile(draw: CanvasRenderingContext2D, set: Tileset, img: HTMLImageElement, gid: number, x: number, y: number, w: number, h: number): void {
  const local = Math.max(0, gid - set.first)
  const cols = Math.max(1, set.columns)
  const sx = set.margin + (local % cols) * (set.tile.w + set.spacing)
  const sy = set.margin + Math.floor(local / cols) * (set.tile.h + set.spacing)
  const inset = Math.max(0, Math.min(2, set.bleedInset ?? 0))
  draw.imageSmoothingEnabled = false
  draw.drawImage(img, sx + inset, sy + inset, set.tile.w - inset * 2, set.tile.h - inset * 2, x, y, w, h)
}
