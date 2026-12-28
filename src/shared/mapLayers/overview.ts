import { areaShared } from './area'
import { COLLISION_CHUNK, chunkKey, readChunkKey } from './chunk'
import type { TileArea } from './collision'

/**
 * A map seen from afar is drawn from its overview: per level, small pictures `OVERVIEW_PIXELS` a side. A level-0
 * picture covers one chunk (a pixel a tile); each level up covers four of the level below (2 × 2), so any zoom draws
 * about a screen's worth of pixels however big the map is.
 */
export const OVERVIEW_PIXELS = COLLISION_CHUNK

/**
 * How many levels a map has, from the longest way its area reaches from 0,0. Pictures either side of 0 never share one
 * a level up, so the top level shows all of it in one picture, or up to four when it reaches left of or above 0.
 */
export function overviewLevels(area: TileArea): number {
  const furthest = Math.max(1, -area.column, -area.row, area.column + area.columns, area.row + area.rows)
  return Math.ceil(Math.log2(Math.ceil(furthest / COLLISION_CHUNK))) + 1
}

/** A picture's key read (chunk keys, and those of every level above, are written alike). */
function pictureKey(key: string): [number, number] {
  const at = readChunkKey(key)
  if (!at) throw new Error(`"${key}" is not an overview picture.`)
  return at
}

/** The key of the level-`level` picture holding the level-0 chunk `key` ("column,row" of chunks). */
export function overviewKeyOf(key: string, level: number): string {
  const [c, r] = pictureKey(key)
  return chunkKey(c >> level, r >> level)
}

/** The four keys one level down that a picture's key covers (left to right, top to bottom). */
export function overviewChildren(key: string): [string, string, string, string] {
  const [c, r] = pictureKey(key)
  return [chunkKey(c * 2, r * 2), chunkKey(c * 2 + 1, r * 2), chunkKey(c * 2, r * 2 + 1), chunkKey(c * 2 + 1, r * 2 + 1)]
}

/** Where a level-`level` picture lies: its corner and side, in tiles. */
export function overviewPlace(key: string, level: number): { column: number; row: number; span: number } {
  const [c, r] = pictureKey(key)
  const span = COLLISION_CHUNK * 2 ** level
  return { column: c * span, row: r * span, span }
}

/** A map is drawn from its overview while a tile covers no more than this many screen pixels, so no view of it reads more than a few chunks of ground. */
const OVERVIEW_TILE_PIXELS = 3

/**
 * The overview level a map is drawn from at a zoom (screen pixels per map pixel), or null while it is close enough to
 * draw its chunks: the level whose pixels are about one screen pixel, or the finest one closer in.
 */
export function overviewLevel(zoom: number, tile: { w: number; h: number }): number | null {
  const tilePixels = Math.max(tile.w, tile.h) * zoom
  if (tilePixels > OVERVIEW_TILE_PIXELS) return null
  const onScreen = tilePixels * COLLISION_CHUNK
  return Math.max(0, Math.floor(Math.log2(OVERVIEW_PIXELS / Math.max(onScreen, Number.EPSILON))))
}

/** The keys of the level-`level` pictures over part of a map (`area`, in tiles), kept to the map's own area `within`. */
export function overviewKeysOver(within: TileArea, level: number, area: TileArea = within): string[] {
  const seen = areaShared(within, area)
  if (!seen) return []
  const span = COLLISION_CHUNK * 2 ** level
  const keys: string[] = []
  for (let r = Math.floor(seen.row / span); r * span < seen.row + seen.rows; r++) {
    for (let c = Math.floor(seen.column / span); c * span < seen.column + seen.columns; c++) keys.push(chunkKey(c, r))
  }
  return keys
}

/**
 * A picture one level up made from its four children (`overviewChildren` order, null where one has none): each pixel
 * the average of the 2 × 2 below it, weighted by how opaque each is.
 */
export function overviewParent(children: readonly (Uint8Array | null)[]): Uint8Array {
  const side = OVERVIEW_PIXELS
  const half = side / 2
  const out = new Uint8Array(side * side * 4)
  children.forEach((child, i) => {
    if (!child) return
    const ox = (i % 2) * half
    const oy = Math.floor(i / 2) * half
    for (let y = 0; y < half; y++) {
      for (let x = 0; x < half; x++) {
        let r = 0
        let g = 0
        let b = 0
        let a = 0
        for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
          const p = ((y * 2 + dy) * side + x * 2 + dx) * 4
          const alpha = child[p + 3]
          r += child[p] * alpha
          g += child[p + 1] * alpha
          b += child[p + 2] * alpha
          a += alpha
        }
        const o = ((oy + y) * side + ox + x) * 4
        if (!a) continue
        out[o] = Math.round(r / a)
        out[o + 1] = Math.round(g / a)
        out[o + 2] = Math.round(b / a)
        out[o + 3] = Math.round(a / 4)
      }
    }
  })
  return out
}
