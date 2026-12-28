import { Readable } from 'node:stream'
import zlib from 'node:zlib'
import { COLLISION_CHUNK, chunkKey, chunkSlot } from '@shared/mapLayers/chunk'

/** Visits each chunk of tiles (its key and its tiles, row by row) of one band of chunk rows, before the next band is read. */
export type ChunkVisit = (key: string, part: readonly number[]) => void

/** A layer's tiles read from a file a band of chunk rows at a time: never more than one band is held. */
export type TileBands = (visit: ChunkVisit) => Promise<void>

/** How many base64 characters are decoded at a time (a multiple of 4, so each block decodes alone). */
const BASE64_BLOCK = 1 << 16

/** A whole chunk with no tiles. */
const emptyChunk = () => new Array<number>(COLLISION_CHUNK * COLLISION_CHUNK).fill(0)

/**
 * Cuts one band of rows (`rows` of them, starting at chunk row `band`, `columns` tiles across, the gid of tile (c, r)
 * given by `gid`) into whole chunks, visiting each one that holds a tile.
 */
function cutBand(columns: number, rows: number, band: number, gid: (c: number, r: number) => number, visit: ChunkVisit): void {
  for (let c0 = 0; c0 < columns; c0 += COLLISION_CHUNK) {
    const part = emptyChunk()
    let any = false
    for (let r = 0; r < rows; r++) {
      for (let c = c0; c < Math.min(columns, c0 + COLLISION_CHUNK); c++) {
        const t = gid(c, r)
        if (!(t > 0)) continue
        part[chunkSlot(c, r)] = Math.floor(t)
        any = true
      }
    }
    if (any) visit(chunkKey(c0 / COLLISION_CHUNK, band), part)
  }
}

/** Tiles given as a list of numbers (Tiled's CSV form), read a band at a time. */
export function listBands(columns: number, rows: number, list: readonly unknown[]): TileBands {
  return async (visit) => {
    for (let band = 0; band * COLLISION_CHUNK < rows; band++) {
      const top = band * COLLISION_CHUNK
      const h = Math.min(COLLISION_CHUNK, rows - top)
      cutBand(columns, h, band, (c, r) => {
        const t = list[(top + r) * columns + c]
        return typeof t === 'number' && Number.isFinite(t) ? t : 0
      }, visit)
    }
  }
}

/** A base64 string decoded a block at a time. */
function* base64Blocks(text: string): Generator<Buffer> {
  const clean = text.trim()
  for (let at = 0; at < clean.length; at += BASE64_BLOCK) yield Buffer.from(clean.slice(at, at + BASE64_BLOCK), 'base64')
}

/** What inflates a layer's bytes as they arrive, for each compression Tiled writes that can be read a piece at a time. */
const inflaters: Readonly<Record<string, () => zlib.Inflate | zlib.Gunzip>> = {
  zlib: () => zlib.createInflate(),
  gzip: () => zlib.createGunzip()
}

/** Whether Seven can read tiles compressed so ('' for none). */
export const readsCompression = (compression: string): boolean => !compression || Object.hasOwn(inflaters, compression)

/**
 * Tiles given as base64 (compressed with `compression`, or not), 4 bytes a tile, read a band at a time: the base64 is
 * decoded a block at a time and inflated as it streams, and each band is cut into chunks as soon as its rows are in.
 */
export function base64Bands(columns: number, rows: number, text: string, compression: string): TileBands {
  return async (visit) => {
    const make = compression ? inflaters[compression] : null
    const blocks = Readable.from(base64Blocks(text))
    const bytes: AsyncIterable<Buffer> = make ? blocks.pipe(make()) : blocks
    const rowBytes = columns * 4
    let band = 0
    let held: Buffer = Buffer.alloc(0)
    const bandBytes = () => rowBytes * Math.min(COLLISION_CHUNK, rows - band * COLLISION_CHUNK)
    const cut = (from: Buffer, h: number) => cutBand(columns, h, band, (c, r) => from.readUInt32LE((r * columns + c) * 4), visit)
    for await (const piece of bytes) {
      held = held.length ? Buffer.concat([held, piece]) : piece
      while (band * COLLISION_CHUNK < rows && held.length >= bandBytes()) {
        const size = bandBytes()
        cut(held, size / rowBytes)
        held = held.subarray(size)
        band++
      }
    }
    // A file that ends early leaves the rest of the layer empty, as Tiled reads it.
    if (band * COLLISION_CHUNK < rows && held.length >= rowBytes) cut(held, Math.floor(held.length / rowBytes))
  }
}

/** One of a Tiled infinite map's chunks: where it sits, its size, and how its tiles are read. */
export interface PlacedChunk {
  x: number
  y: number
  width: number
  height: number
  /** Its tiles, row by row. */
  tiles: () => Promise<ArrayLike<number>>
}

/**
 * The tiles of an infinite map's chunks (any size, anywhere, left of and above 0,0 too) laid onto Seven's chunks a band
 * at a time: only the chunks that reach a band are read for it, each tile written straight into the chunk it lands in.
 */
export function placedBands(chunks: readonly PlacedChunk[]): TileBands {
  return async (visit) => {
    const byBand = new Map<number, PlacedChunk[]>()
    for (const c of chunks) {
      for (let band = Math.floor(c.y / COLLISION_CHUNK); band * COLLISION_CHUNK < c.y + c.height; band++) {
        const reaching = byBand.get(band)
        if (reaching) reaching.push(c)
        else byBand.set(band, [c])
      }
    }
    for (const [band, reaching] of [...byBand].sort(([a], [b]) => a - b)) {
      const top = band * COLLISION_CHUNK
      const parts = new Map<number, number[]>()
      for (const c of reaching) {
        const tiles = await c.tiles()
        // A chunk giving fewer tiles than its size leaves the rest empty, as Tiled reads it.
        const given = Math.min(c.height, Math.ceil(tiles.length / c.width))
        for (let y = Math.max(top, c.y); y < Math.min(top + COLLISION_CHUNK, c.y + given); y++) {
          for (let x = c.x; x < Math.min(c.x + c.width, c.x + tiles.length); x++) {
            const gid = Number(tiles[(y - c.y) * c.width + (x - c.x)]) || 0
            if (gid <= 0) continue
            const column = Math.floor(x / COLLISION_CHUNK)
            const part = parts.get(column) ?? parts.set(column, emptyChunk()).get(column)!
            part[chunkSlot(x, y)] = Math.floor(gid)
          }
        }
      }
      for (const [column, part] of [...parts].sort(([a], [b]) => a - b)) visit(chunkKey(column, band), part)
    }
  }
}

/** All the tiles one infinite-map chunk holds (4 bytes a tile; small, by Tiled's making). */
export async function tilesOf(text: string, compression: string): Promise<number[]> {
  const make = compression ? inflaters[compression] : null
  const blocks = Readable.from(base64Blocks(text))
  const pieces: Buffer[] = []
  for await (const piece of (make ? blocks.pipe(make()) : blocks) as AsyncIterable<Buffer>) pieces.push(piece)
  const all = Buffer.concat(pieces)
  return Array.from({ length: Math.floor(all.length / 4) }, (_, i) => all.readUInt32LE(i * 4))
}
