import type { Tileset } from '@shared/maps'
import { insetSliceRect } from '@shared/spriteAtlas'
import { data } from '../data/hub'
import { readPng, type Pixels } from '../util/png'

/** Every tile of a tileset at one size, one after the other, four bytes a pixel. */
export interface TileSheet {
  /** Pixels across and down of one tile. */
  width: number
  height: number
  pixels: Uint32Array
  /** The same pixels, a byte at a time. */
  bytes: Uint8Array
}

const sheets = new Map<string, { stamp: string; sheet: TileSheet }>()

/** The picture a tileset's tiles are cut from, when the engine can read it (a PNG). */
const pictureOf = (tileset: Tileset) => {
  const meta = data.assets.metaFor(tileset.image)
  return meta?.mime === 'image/png' ? meta : null
}

/** What a tileset's tiles look like comes from: its picture as it is now, and how its tiles are cut from it. Null when the engine can't read the picture. */
export function tilesetLook(tileset: Tileset): string | null {
  const meta = pictureOf(tileset)
  if (!meta) return null
  const { tile, columns, count, margin, spacing, bleedInset } = tileset
  return JSON.stringify([meta.id, meta.fingerprint ?? meta.size, tile.w, tile.h, columns, count, margin, spacing, bleedInset ?? 0])
}

/** How much of each source pixel lies between `from` and `to`, as pairs of its place and its share. */
function covered(from: number, to: number, end: number): [number, number][] {
  const out: [number, number][] = []
  for (let at = Math.max(0, Math.floor(from)); at < Math.min(end, Math.ceil(to)); at++) {
    const share = Math.min(to, at + 1) - Math.max(from, at)
    if (share > 0) out.push([at, share])
  }
  return out
}

/** One pixel: the average of the source pixels these columns and rows cover, by their share and how solid they are. */
function averaged({ width, rgba }: Pixels, columns: readonly [number, number][], rows: readonly [number, number][]): [number, number, number, number] {
  let r = 0
  let g = 0
  let b = 0
  let a = 0
  let area = 0
  for (const [y, tall] of rows) {
    for (const [x, wide] of columns) {
      const at = (y * width + x) * 4
      const solid = rgba[at + 3] * tall * wide
      r += rgba[at] * solid
      g += rgba[at + 1] * solid
      b += rgba[at + 2] * solid
      a += solid
      area += tall * wide
    }
  }
  return a ? [Math.round(r / a), Math.round(g / a), Math.round(b / a), Math.round(a / area)] : [0, 0, 0, 0]
}

/** Every tile of a tileset at `scale`, made once for each picture and scale. Null when the engine can't read its picture. */
export function scaledTiles(tileset: Tileset, scale: number): TileSheet | null {
  const look = tilesetLook(tileset)
  const meta = pictureOf(tileset)
  if (look === null || !meta) return null
  const stamp = `${look}@${scale}`
  const known = sheets.get(tileset.image)
  if (known?.stamp === stamp) return known.sheet
  const picture = readPng(data.assets.readBytes(meta))
  const width = Math.max(1, Math.round(tileset.tile.w * scale))
  const height = Math.max(1, Math.round(tileset.tile.h * scale))
  const pixels = new Uint32Array(tileset.count * width * height)
  const bytes = new Uint8Array(pixels.buffer)
  for (let i = 0; i < tileset.count; i++) {
    const { sx, sy, sw, sh } = insetSliceRect(
      {
        x: tileset.margin + (i % tileset.columns) * (tileset.tile.w + tileset.spacing),
        y: tileset.margin + Math.floor(i / tileset.columns) * (tileset.tile.h + tileset.spacing),
        w: tileset.tile.w,
        h: tileset.tile.h
      },
      tileset.bleedInset ?? 0
    )
    const columns = Array.from({ length: width }, (_, x) => covered(sx + (x * sw) / width, sx + ((x + 1) * sw) / width, picture.width))
    for (let y = 0; y < height; y++) {
      const rows = covered(sy + (y * sh) / height, sy + ((y + 1) * sh) / height, picture.height)
      for (let x = 0; x < width; x++) bytes.set(averaged(picture, columns[x], rows), ((i * height + y) * width + x) * 4)
    }
  }
  const sheet = { width, height, pixels, bytes }
  sheets.set(tileset.image, { stamp, sheet })
  return sheet
}
